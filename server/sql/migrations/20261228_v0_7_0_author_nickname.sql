-- 校园食集（Campus Eats） v0.7.0 · 帖子 / 评论作者字段与昵称规范
-- 说明：
--   1. posts / post_comments 新增 author_id（与 user_id 一致，关联 profiles 与 Supabase auth.users）与 author_name（冗余昵称，由后端按 profiles.nickname 写入）；
--   2. 回填既有数据的 author_id / author_name，不删除、不覆盖现有店铺、榜单、账号与社区内容；
--   3. 更新帖子 / 评论的 RLS 策略：登录用户只能以自己的 author_id 与当前资料昵称写入；
--   4. 可重复执行，单事务；执行前请先备份数据库。

BEGIN;

-- 1) 幂等补列
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS author_id UUID;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS author_name VARCHAR(50) NOT NULL DEFAULT '';
ALTER TABLE public.post_comments ADD COLUMN IF NOT EXISTS author_id UUID;
ALTER TABLE public.post_comments ADD COLUMN IF NOT EXISTS author_name VARCHAR(50) NOT NULL DEFAULT '';

-- 2) 回填作者 ID（与历史 user_id 保持一致）
UPDATE public.posts SET author_id = user_id WHERE author_id IS NULL;
UPDATE public.post_comments SET author_id = user_id WHERE author_id IS NULL;

-- 3) 回填作者昵称（取自 profiles.nickname；无昵称时保留空字符串，由前端提示完善资料）
UPDATE public.posts p
SET author_name = COALESCE((SELECT btrim(pr.nickname) FROM public.profiles pr WHERE pr.id = p.user_id), '')
WHERE p.author_name IS NULL OR p.author_name = '';

UPDATE public.post_comments c
SET author_name = COALESCE((SELECT btrim(pr.nickname) FROM public.profiles pr WHERE pr.id = c.user_id), '')
WHERE c.author_name IS NULL OR c.author_name = '';

-- 4) 外键、非空与一致性约束（幂等）
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_posts_author_profile'
  ) THEN
    ALTER TABLE public.posts
      ADD CONSTRAINT fk_posts_author_profile
      FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_post_comments_author_profile'
  ) THEN
    ALTER TABLE public.post_comments
      ADD CONSTRAINT fk_post_comments_author_profile
      FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_posts_author_same_user'
  ) THEN
    ALTER TABLE public.posts
      ADD CONSTRAINT chk_posts_author_same_user CHECK (author_id = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_post_comments_author_same_user'
  ) THEN
    ALTER TABLE public.post_comments
      ADD CONSTRAINT chk_post_comments_author_same_user CHECK (author_id = user_id);
  END IF;
END
$$;

ALTER TABLE public.posts ALTER COLUMN author_id SET NOT NULL;
ALTER TABLE public.post_comments ALTER COLUMN author_id SET NOT NULL;

-- 5) Supabase：author_id 额外关联 auth.users（本地 PostgreSQL 无 auth.users 时自动跳过）
DO $$
BEGIN
  IF to_regclass('auth.users') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'fk_posts_author_auth_user'
    ) THEN
      ALTER TABLE public.posts
        ADD CONSTRAINT fk_posts_author_auth_user
        FOREIGN KEY (author_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'fk_post_comments_author_auth_user'
    ) THEN
      ALTER TABLE public.post_comments
        ADD CONSTRAINT fk_post_comments_author_auth_user
        FOREIGN KEY (author_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
  END IF;
END
$$;

-- 6) 索引
CREATE INDEX IF NOT EXISTS idx_posts_author_created ON public.posts (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_post_comments_author ON public.post_comments (author_id);

-- 7) 更新 RLS 策略（仅在 Supabase anon/authenticated 与 auth schema 存在时执行）
DO $$
DECLARE
  has_auth boolean;
BEGIN
  IF NOT (
    EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
    AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
  ) THEN
    RAISE NOTICE '未检测到 Supabase anon/authenticated 角色，跳过 RLS 策略更新';
    RETURN;
  END IF;

  SELECT (
    to_regclass('auth.users') IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'auth' AND p.proname = 'uid'
    )
  ) INTO has_auth;
  IF NOT has_auth THEN
    RAISE NOTICE '未检测到 Supabase auth schema（auth.users / auth.uid），跳过 RLS 策略更新';
    RETURN;
  END IF;

  EXECUTE 'DROP POLICY IF EXISTS posts_insert_own ON public.posts';
  EXECUTE 'CREATE POLICY posts_insert_own ON public.posts
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
             )';

  EXECUTE 'DROP POLICY IF EXISTS posts_update_own ON public.posts';
  EXECUTE 'CREATE POLICY posts_update_own ON public.posts
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
             )';

  EXECUTE 'DROP POLICY IF EXISTS post_comments_insert_own ON public.post_comments';
  EXECUTE 'CREATE POLICY post_comments_insert_own ON public.post_comments
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
               AND EXISTS (
                 SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.status = ''published''
               )
             )';

  EXECUTE 'DROP POLICY IF EXISTS post_comments_update_own ON public.post_comments';
  EXECUTE 'CREATE POLICY post_comments_update_own ON public.post_comments
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
             )';
END
$$;

COMMIT;
