-- 校园食集（Campus Eats） v0.7.0 · 社区帖子 / 评论 / 点赞 / 投票 / 举报
-- 说明：
--   1. 旧版店铺人气投票表 votes 重命名为 shop_votes，保留全部历史数据与原投票功能；
--   2. 新增 posts / post_comments / post_likes / votes（帖子投票）/ vote_options / vote_records / reports；
--   3. 配置完整 RLS：游客可读正常状态内容，登录用户只能写自己的数据，管理员可审核与管理；
--   4. 可重复执行，不删除现有店铺、榜单、评价、收藏、账号等数据。

-- 1) 旧 votes（店铺人气投票）重命名为 shop_votes，避免与新的帖子投票表冲突
DO $$
BEGIN
  IF to_regclass('public.votes') IS NOT NULL
     AND to_regclass('public.shop_votes') IS NULL
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'votes' AND column_name = 'shop_id'
     ) THEN
    ALTER TABLE public.votes RENAME TO shop_votes;
  END IF;
END
$$;

-- 2) 社区帖子
CREATE TABLE IF NOT EXISTS posts (
  id         SERIAL       PRIMARY KEY,
  user_id    UUID         NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title      VARCHAR(120) NOT NULL,
  content    TEXT         NOT NULL,
  shop_id    INT          NULL REFERENCES shops(id) ON DELETE SET NULL,
  status     VARCHAR(20)  NOT NULL DEFAULT 'published'
             CHECK (status IN ('published', 'hidden')),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_posts_title_not_blank CHECK (char_length(btrim(title)) > 0),
  CONSTRAINT chk_posts_content_not_blank CHECK (char_length(btrim(content)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_posts_status_created ON posts (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_user_created ON posts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_shop ON posts (shop_id);

-- 3) 帖子评论
CREATE TABLE IF NOT EXISTS post_comments (
  id         SERIAL      PRIMARY KEY,
  post_id    INT         NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content    TEXT        NOT NULL,
  parent_id  INT         NULL REFERENCES post_comments(id) ON DELETE CASCADE,
  status     VARCHAR(20) NOT NULL DEFAULT 'published'
             CHECK (status IN ('published', 'hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_post_comments_content_not_blank CHECK (char_length(btrim(content)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_post_comments_post_status_created ON post_comments (post_id, status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_post_comments_user ON post_comments (user_id);
CREATE INDEX IF NOT EXISTS idx_post_comments_parent ON post_comments (parent_id);

-- 4) 帖子点赞（同一用户对同一帖子唯一）
CREATE TABLE IF NOT EXISTS post_likes (
  id         SERIAL      PRIMARY KEY,
  post_id    INT         NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_post_like_user_post UNIQUE (user_id, post_id)
);
CREATE INDEX IF NOT EXISTS idx_post_likes_post ON post_likes (post_id);

-- 5) 帖子投票（问题 / 选项 / 投票记录）
CREATE TABLE IF NOT EXISTS votes (
  id         SERIAL       PRIMARY KEY,
  post_id    INT          NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    UUID         NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title      VARCHAR(200) NOT NULL,
  status     VARCHAR(20)  NOT NULL DEFAULT 'published'
             CHECK (status IN ('published', 'hidden')),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_votes_title_not_blank CHECK (char_length(btrim(title)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_votes_post ON votes (post_id);
CREATE INDEX IF NOT EXISTS idx_votes_status_created ON votes (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_votes_user ON votes (user_id);

CREATE TABLE IF NOT EXISTS vote_options (
  id         SERIAL       PRIMARY KEY,
  vote_id    INT          NOT NULL REFERENCES votes(id) ON DELETE CASCADE,
  text       VARCHAR(200) NOT NULL,
  sort       INT          NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_vote_options_text_not_blank CHECK (char_length(btrim(text)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_vote_options_vote_sort ON vote_options (vote_id, sort, id);

CREATE TABLE IF NOT EXISTS vote_records (
  id         SERIAL      PRIMARY KEY,
  vote_id    INT         NOT NULL REFERENCES votes(id) ON DELETE CASCADE,
  option_id  INT         NOT NULL REFERENCES vote_options(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_vote_record_user_vote UNIQUE (user_id, vote_id)
);
CREATE INDEX IF NOT EXISTS idx_vote_records_vote ON vote_records (vote_id);
CREATE INDEX IF NOT EXISTS idx_vote_records_option ON vote_records (option_id);

-- 6) 举报（帖子 / 评论，管理员处理）
CREATE TABLE IF NOT EXISTS reports (
  id          SERIAL       PRIMARY KEY,
  reporter_id UUID         NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  target_type VARCHAR(20)  NOT NULL CHECK (target_type IN ('post', 'comment')),
  target_id   INT          NOT NULL,
  reason      VARCHAR(500) NOT NULL,
  status      VARCHAR(20)  NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'resolved', 'rejected')),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  handled_at  TIMESTAMPTZ  NULL,
  handled_by  UUID         NULL REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT chk_reports_reason_not_blank CHECK (char_length(btrim(reason)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_reports_status_created ON reports (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_target ON reports (target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON reports (reporter_id);

-- 7) Supabase：posts.user_id 额外关联 auth.users（本地 PostgreSQL 无 auth.users 时自动跳过）
DO $$
BEGIN
  IF to_regclass('auth.users') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'fk_posts_auth_user'
     ) THEN
    ALTER TABLE public.posts
      ADD CONSTRAINT fk_posts_auth_user
      FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END
$$;

-- 8) updated_at 触发器
DROP TRIGGER IF EXISTS trg_posts_updated_at ON posts;
CREATE TRIGGER trg_posts_updated_at BEFORE UPDATE ON posts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_votes_updated_at ON votes;
CREATE TRIGGER trg_votes_updated_at BEFORE UPDATE ON votes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 9) RLS 与授权（Supabase 角色与 auth schema 存在时执行）
DO $$
DECLARE
  tbl text;
  pol record;
  has_auth boolean;
BEGIN
  IF NOT (
    EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
    AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
  ) THEN
    RAISE NOTICE '未检测到 Supabase anon/authenticated 角色，跳过 RLS 策略配置';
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
    RAISE NOTICE '未检测到 Supabase auth schema（auth.users / auth.uid），跳过 RLS 策略配置';
    RETURN;
  END IF;

  EXECUTE $fn$
    CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $body$
      SELECT EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')
      );
    $body$;
  $fn$;
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated';

  FOREACH tbl IN ARRAY ARRAY[
    'profiles', 'categories', 'shops', 'dishes', 'rankings', 'ranking_items',
    'reviews', 'shop_votes', 'shop_reviews', 'favorites',
    'posts', 'post_comments', 'post_likes', 'votes', 'vote_options', 'vote_records', 'reports'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    FOR pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;
  END LOOP;

  EXECUTE 'REVOKE ALL ON TABLE public.admins FROM anon, authenticated';
  EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated';

  -- 公共只读（游客与登录用户均可读取正常状态内容）
  EXECUTE 'GRANT SELECT ON public.categories, public.shops, public.dishes,
             public.rankings, public.ranking_items, public.reviews,
             public.posts, public.post_comments, public.post_likes,
             public.votes, public.vote_options TO anon, authenticated';
  EXECUTE 'CREATE POLICY categories_select_active ON public.categories
             FOR SELECT TO anon, authenticated USING (status = ''active'')';
  EXECUTE 'CREATE POLICY shops_select_published ON public.shops
             FOR SELECT TO anon, authenticated USING (
               status = ''published'' AND EXISTS (
                 SELECT 1 FROM public.categories c
                 WHERE c.id = category_id AND c.status = ''active''
               )
             )';
  EXECUTE 'CREATE POLICY dishes_select_published ON public.dishes
             FOR SELECT TO anon, authenticated USING (EXISTS (
               SELECT 1 FROM public.shops s
               JOIN public.categories c ON c.id = s.category_id
               WHERE s.id = shop_id AND s.status = ''published'' AND c.status = ''active''
             ))';
  EXECUTE 'CREATE POLICY rankings_select_published ON public.rankings
             FOR SELECT TO anon, authenticated USING (status = ''published'')';
  EXECUTE 'CREATE POLICY ranking_items_select_published ON public.ranking_items
             FOR SELECT TO anon, authenticated USING (EXISTS (
               SELECT 1 FROM public.rankings r
               JOIN public.shops s ON s.id = shop_id
               JOIN public.categories c ON c.id = s.category_id
               WHERE r.id = ranking_id AND r.status = ''published''
                 AND s.status = ''published'' AND c.status = ''active''
             ))';
  EXECUTE 'CREATE POLICY reviews_select_published ON public.reviews
             FOR SELECT TO anon, authenticated USING (status = ''published'')';
  EXECUTE 'CREATE POLICY posts_select_published ON public.posts
             FOR SELECT TO anon, authenticated USING (status = ''published'')';
  EXECUTE 'CREATE POLICY post_comments_select_published ON public.post_comments
             FOR SELECT TO anon, authenticated USING (
               status = ''published'' AND EXISTS (
                 SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.status = ''published''
               )
             )';
  EXECUTE 'CREATE POLICY post_likes_select_published ON public.post_likes
             FOR SELECT TO anon, authenticated USING (EXISTS (
               SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.status = ''published''
             ))';
  EXECUTE 'CREATE POLICY votes_select_published ON public.votes
             FOR SELECT TO anon, authenticated USING (status = ''published'')';
  EXECUTE 'CREATE POLICY vote_options_select_published ON public.vote_options
             FOR SELECT TO anon, authenticated USING (EXISTS (
               SELECT 1 FROM public.votes v WHERE v.id = vote_id AND v.status = ''published''
             ))';

  -- 普通登录用户
  EXECUTE 'GRANT SELECT ON public.profiles TO authenticated';
  EXECUTE 'GRANT UPDATE (nickname, avatar_url) ON public.profiles TO authenticated';
  EXECUTE 'CREATE POLICY profiles_select_own ON public.profiles
             FOR SELECT TO authenticated USING (id = auth.uid())';
  EXECUTE 'CREATE POLICY profiles_update_own ON public.profiles
             FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid())';

  EXECUTE 'GRANT INSERT ON public.shops TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.shops_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY shops_select_own ON public.shops
             FOR SELECT TO authenticated USING (submitted_by = auth.uid())';
  EXECUTE 'CREATE POLICY shops_insert_own_pending ON public.shops
             FOR INSERT TO authenticated WITH CHECK (
               submitted_by = auth.uid()
               AND status = ''pending''
               AND source = ''user''
               AND review_note = ''''
               AND reviewed_at IS NULL
               AND reviewed_by IS NULL
             )';

  EXECUTE 'GRANT SELECT ON public.shop_reviews TO authenticated';
  EXECUTE 'CREATE POLICY shop_reviews_select_own ON public.shop_reviews
             FOR SELECT TO authenticated USING (EXISTS (
               SELECT 1 FROM public.shops s
               WHERE s.id = shop_id AND s.submitted_by = auth.uid()
             ))';

  EXECUTE 'GRANT SELECT, INSERT, DELETE ON public.favorites TO authenticated';
  EXECUTE 'CREATE POLICY favorites_select_own ON public.favorites
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY favorites_insert_own ON public.favorites
             FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY favorites_delete_own ON public.favorites
             FOR DELETE TO authenticated USING (user_id = auth.uid())';

  -- 帖子：自己的帖子可读写，公开只展示 published
  EXECUTE 'GRANT INSERT, UPDATE, DELETE ON public.posts TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.posts_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY posts_select_own ON public.posts
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY posts_insert_own ON public.posts
             FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND status = ''published'')';
  EXECUTE 'CREATE POLICY posts_update_own ON public.posts
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (user_id = auth.uid() AND status = ''published'')';
  EXECUTE 'CREATE POLICY posts_delete_own ON public.posts
             FOR DELETE TO authenticated USING (user_id = auth.uid())';

  -- 评论
  EXECUTE 'GRANT INSERT, UPDATE, DELETE ON public.post_comments TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.post_comments_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY post_comments_select_own ON public.post_comments
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY post_comments_insert_own ON public.post_comments
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid() AND status = ''published''
               AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.status = ''published'')
             )';
  EXECUTE 'CREATE POLICY post_comments_update_own ON public.post_comments
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (user_id = auth.uid() AND status = ''published'')';
  EXECUTE 'CREATE POLICY post_comments_delete_own ON public.post_comments
             FOR DELETE TO authenticated USING (user_id = auth.uid())';

  -- 点赞
  EXECUTE 'GRANT INSERT, DELETE ON public.post_likes TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.post_likes_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY post_likes_insert_own ON public.post_likes
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.status = ''published'')
             )';
  EXECUTE 'CREATE POLICY post_likes_delete_own ON public.post_likes
             FOR DELETE TO authenticated USING (user_id = auth.uid())';

  -- 投票（问题、选项、记录）
  EXECUTE 'GRANT INSERT, UPDATE, DELETE ON public.votes TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.votes_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY votes_select_own ON public.votes
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY votes_insert_own ON public.votes
             FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND status = ''published'')';
  EXECUTE 'CREATE POLICY votes_update_own ON public.votes
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (user_id = auth.uid() AND status = ''published'')';
  EXECUTE 'CREATE POLICY votes_delete_own ON public.votes
             FOR DELETE TO authenticated USING (user_id = auth.uid())';

  EXECUTE 'GRANT INSERT, UPDATE, DELETE ON public.vote_options TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.vote_options_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY vote_options_insert_own ON public.vote_options
             FOR INSERT TO authenticated WITH CHECK (EXISTS (
               SELECT 1 FROM public.votes v
               WHERE v.id = vote_id AND v.user_id = auth.uid() AND v.status = ''published''
             ))';
  EXECUTE 'CREATE POLICY vote_options_update_own ON public.vote_options
             FOR UPDATE TO authenticated USING (EXISTS (
               SELECT 1 FROM public.votes v WHERE v.id = vote_id AND v.user_id = auth.uid()
             )) WITH CHECK (EXISTS (
               SELECT 1 FROM public.votes v WHERE v.id = vote_id AND v.user_id = auth.uid()
             ))';
  EXECUTE 'CREATE POLICY vote_options_delete_own ON public.vote_options
             FOR DELETE TO authenticated USING (EXISTS (
               SELECT 1 FROM public.votes v WHERE v.id = vote_id AND v.user_id = auth.uid()
             ))';

  EXECUTE 'GRANT SELECT, INSERT ON public.vote_records TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.vote_records_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY vote_records_select_own ON public.vote_records
             FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin())';
  EXECUTE 'CREATE POLICY vote_records_insert_own ON public.vote_records
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND EXISTS (SELECT 1 FROM public.votes v WHERE v.id = vote_id AND v.status = ''published'')
               AND EXISTS (
                 SELECT 1 FROM public.vote_options o
                 WHERE o.id = option_id AND o.vote_id = vote_id
               )
             )';

  -- 举报
  EXECUTE 'GRANT SELECT, INSERT ON public.reports TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.reports_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY reports_select_own ON public.reports
             FOR SELECT TO authenticated USING (reporter_id = auth.uid() OR public.is_admin())';
  EXECUTE 'CREATE POLICY reports_insert_own ON public.reports
             FOR INSERT TO authenticated WITH CHECK (reporter_id = auth.uid() AND status = ''pending'')';

  -- 管理员（profiles.role in ('admin','super_admin')）
  EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories, public.shops,
             public.dishes, public.rankings, public.ranking_items, public.reviews,
             public.shop_votes, public.shop_reviews, public.posts, public.post_comments,
             public.post_likes, public.votes, public.vote_options, public.vote_records,
             public.reports TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated';
  EXECUTE 'CREATE POLICY profiles_select_admin ON public.profiles
             FOR SELECT TO authenticated USING (public.is_admin())';
  EXECUTE 'CREATE POLICY categories_admin_all ON public.categories
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY shops_admin_all ON public.shops
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY dishes_admin_all ON public.dishes
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY rankings_admin_all ON public.rankings
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY ranking_items_admin_all ON public.ranking_items
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY reviews_admin_all ON public.reviews
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY shop_votes_admin_all ON public.shop_votes
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY shop_reviews_admin_all ON public.shop_reviews
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY posts_admin_all ON public.posts
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY post_comments_admin_all ON public.post_comments
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY post_likes_admin_all ON public.post_likes
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY votes_admin_all ON public.votes
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY vote_options_admin_all ON public.vote_options
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY vote_records_admin_all ON public.vote_records
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY reports_admin_all ON public.reports
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
END
$$;
