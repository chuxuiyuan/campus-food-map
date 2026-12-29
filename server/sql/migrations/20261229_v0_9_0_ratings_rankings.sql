-- 校园食集（Campus Eats） v0.9.0 · 用户评分 / 平台测评 / 评分审核与审计 / 自动榜单 / 帖子置顶有效期
-- 说明：
--   1. 仅新增表、列、索引、约束与 RLS 策略，不删除、不覆盖现有店铺、榜单、账号、帖子、评论与评价数据；
--   2. 新增 shop_ratings / admin_shop_ratings / shop_rating_audit / user_admin_status / admin_operation_logs；
--      既有 shop_reviews 为 v0.6 店铺审核记录表，保持不覆盖；v0.9 的文字评价存放在 shop_ratings.review；
--   3. rankings 增加 type / rule_config / calculation_note，支持自动榜单（高分榜 / 人气榜 / 好评榜 / 编辑推荐榜）；
--   4. posts 增加 pin_expires_at；shops 增加 view_count；profiles 增加 can_rate / last_login_at；
--   5. 管理员角色只能由数据库配置：profiles.role 不对客户端开放，且由触发器拦截非数据库角色修改；
--   6. 可重复执行，单事务；⚠️ 执行前请务必先执行备份：
--        pg_dump -Fc "$DATABASE_URL" -f backup-before-v0.9.0.dump
--   7. 本地测试可使用 server/scripts/backup-db.sh（需配置本地数据库连接参数）。

BEGIN;

-- ───────────────────────── 1) 基础字段增强 ─────────────────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS can_rate BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ NULL;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS view_count INT NOT NULL DEFAULT 0;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS pin_expires_at TIMESTAMPTZ NULL;
ALTER TABLE public.reviews ALTER COLUMN nickname SET DEFAULT '';

ALTER TABLE public.rankings ADD COLUMN IF NOT EXISTS type VARCHAR(30) NOT NULL DEFAULT 'manual';
ALTER TABLE public.rankings ADD COLUMN IF NOT EXISTS rule_config JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.rankings ADD COLUMN IF NOT EXISTS calculation_note TEXT NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_rankings_type') THEN
    ALTER TABLE public.rankings
      ADD CONSTRAINT chk_rankings_type CHECK (type IN ('manual', 'high_score', 'popular', 'recent_good', 'editor_pick'));
  END IF;
END
$$;
CREATE INDEX IF NOT EXISTS idx_rankings_type_status ON public.rankings (type, status);

-- 举报对象类型扩展为包含评分（恶意评分举报）
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_target_type_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_target_type_check CHECK (target_type IN ('post', 'comment', 'message', 'rating'));
CREATE INDEX IF NOT EXISTS idx_reports_target_rating ON public.reports (target_type, target_id)
  WHERE target_type = 'rating';

-- ───────────────────────── 2) 用户评分 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.shop_ratings (
  id            SERIAL       PRIMARY KEY,
  shop_id       INT          NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  user_id       UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  score         NUMERIC(2,1) NOT NULL,
  review        TEXT         NOT NULL DEFAULT '',
  status        VARCHAR(20)  NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'hidden', 'deleted')),
  hidden_reason TEXT         NOT NULL DEFAULT '',
  handled_by    UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  handled_at    TIMESTAMPTZ  NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_shop_ratings_shop_user UNIQUE (shop_id, user_id),
  CONSTRAINT chk_shop_ratings_score CHECK (score >= 1 AND score <= 5),
  CONSTRAINT chk_shop_ratings_half_star CHECK (score * 2 = floor(score * 2)),
  CONSTRAINT chk_shop_ratings_review_length CHECK (char_length(review) <= 1000)
);
CREATE INDEX IF NOT EXISTS idx_shop_ratings_shop_status_created ON public.shop_ratings (shop_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_ratings_user ON public.shop_ratings (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_ratings_status ON public.shop_ratings (status, created_at DESC);

DROP TRIGGER IF EXISTS trg_shop_ratings_updated_at ON public.shop_ratings;
CREATE TRIGGER trg_shop_ratings_updated_at BEFORE UPDATE ON public.shop_ratings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 3) 管理员平台测评 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.admin_shop_ratings (
  id         SERIAL       PRIMARY KEY,
  shop_id    INT          NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  admin_id   UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  score      NUMERIC(2,1) NOT NULL,
  comment    TEXT         NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_admin_shop_ratings_shop_admin UNIQUE (shop_id, admin_id),
  CONSTRAINT chk_admin_shop_ratings_score CHECK (score >= 1 AND score <= 5),
  CONSTRAINT chk_admin_shop_ratings_half_star CHECK (score * 2 = floor(score * 2)),
  CONSTRAINT chk_admin_shop_ratings_comment_length CHECK (char_length(comment) <= 1000)
);
CREATE INDEX IF NOT EXISTS idx_admin_shop_ratings_shop ON public.admin_shop_ratings (shop_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_admin_shop_ratings_updated_at ON public.admin_shop_ratings;
CREATE TRIGGER trg_admin_shop_ratings_updated_at BEFORE UPDATE ON public.admin_shop_ratings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 4) 评分审计与操作日志 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.shop_rating_audit (
  id            SERIAL       PRIMARY KEY,
  shop_id       INT          NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  rating_id     INT          NULL,
  operator_id   UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  operator_role VARCHAR(20)  NOT NULL DEFAULT 'admin',
  action        VARCHAR(50)  NOT NULL,
  old_score     NUMERIC(2,1) NULL,
  new_score     NUMERIC(2,1) NULL,
  reason        TEXT         NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shop_rating_audit_shop ON public.shop_rating_audit (shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_rating_audit_rating ON public.shop_rating_audit (rating_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_rating_audit_operator ON public.shop_rating_audit (operator_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_admin_status (
  user_id        UUID         PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  status         VARCHAR(20)  NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active', 'muted', 'banned')),
  rating_allowed BOOLEAN      NOT NULL DEFAULT TRUE,
  muted_until    TIMESTAMPTZ  NULL,
  reason         TEXT         NOT NULL DEFAULT '',
  updated_by     UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_admin_status_status ON public.user_admin_status (status);
CREATE INDEX IF NOT EXISTS idx_user_admin_status_updated_by ON public.user_admin_status (updated_by);

CREATE TABLE IF NOT EXISTS public.admin_operation_logs (
  id          SERIAL       PRIMARY KEY,
  admin_id    UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  action      VARCHAR(80)  NOT NULL,
  target_type VARCHAR(30)  NOT NULL,
  target_id   VARCHAR(80)  NULL,
  reason      TEXT         NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_operation_logs_created ON public.admin_operation_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_operation_logs_target ON public.admin_operation_logs (target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_admin_operation_logs_admin ON public.admin_operation_logs (admin_id, created_at DESC);

-- 账号写权限辅助函数（供后端与 PostgREST RLS 共用）
CREATE OR REPLACE FUNCTION public.is_account_write_allowed(uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM public.user_admin_status u
    WHERE u.user_id = uid
      AND (
        u.status = 'banned'
        OR (
          u.status = 'muted'
          AND (u.muted_until IS NULL OR u.muted_until > NOW())
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_account_rating_allowed(uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_account_write_allowed(uid)
    AND COALESCE(
      (SELECT u.rating_allowed FROM public.user_admin_status u WHERE u.user_id = uid),
      TRUE
    )
    AND COALESCE(
      (SELECT p.can_rate FROM public.profiles p WHERE p.id = uid),
      TRUE
    );
$$;

-- 管理员角色只能由数据库配置：拦截 anon / authenticated 修改 profiles.role
CREATE OR REPLACE FUNCTION public.enforce_profile_role_db_only()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role AND current_user IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION '管理员角色只能由数据库配置';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_profiles_role_guard ON public.profiles;
CREATE TRIGGER trg_profiles_role_guard BEFORE UPDATE OF role ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_role_db_only();

-- ───────────────────────── 5) Supabase auth.users 外键 ─────────────────────────
DO $$
BEGIN
  IF to_regclass('auth.users') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_shop_ratings_user_auth_user') THEN
      ALTER TABLE public.shop_ratings
        ADD CONSTRAINT fk_shop_ratings_user_auth_user
        FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_shop_ratings_handled_by_auth_user') THEN
      ALTER TABLE public.shop_ratings
        ADD CONSTRAINT fk_shop_ratings_handled_by_auth_user
        FOREIGN KEY (handled_by) REFERENCES auth.users(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_admin_shop_ratings_admin_auth_user') THEN
      ALTER TABLE public.admin_shop_ratings
        ADD CONSTRAINT fk_admin_shop_ratings_admin_auth_user
        FOREIGN KEY (admin_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_shop_rating_audit_operator_auth_user') THEN
      ALTER TABLE public.shop_rating_audit
        ADD CONSTRAINT fk_shop_rating_audit_operator_auth_user
        FOREIGN KEY (operator_id) REFERENCES auth.users(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_admin_operation_logs_admin_auth_user') THEN
      ALTER TABLE public.admin_operation_logs
        ADD CONSTRAINT fk_admin_operation_logs_admin_auth_user
        FOREIGN KEY (admin_id) REFERENCES auth.users(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_user_admin_status_user_auth_user') THEN
      ALTER TABLE public.user_admin_status
        ADD CONSTRAINT fk_user_admin_status_user_auth_user
        FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_user_admin_status_updated_by_auth_user') THEN
      ALTER TABLE public.user_admin_status
        ADD CONSTRAINT fk_user_admin_status_updated_by_auth_user
        FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
    END IF;
  END IF;
END
$$;

-- ───────────────────────── 6) v0.9.0 RLS ─────────────────────────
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
    RAISE NOTICE '未检测到 Supabase anon/authenticated 角色，跳过 v0.9 RLS 策略配置';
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
    RAISE NOTICE '未检测到 Supabase auth schema（auth.users / auth.uid），跳过 v0.9 RLS 策略配置';
    RETURN;
  END IF;

  FOREACH tbl IN ARRAY ARRAY[
    'shop_ratings', 'admin_shop_ratings', 'shop_rating_audit', 'user_admin_status', 'admin_operation_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    FOR pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;
  END LOOP;

  -- 用户评分：游客只能读 active 且店铺公开的评分；登录用户可读 active / 自己的记录，仅可写自己的评分
  EXECUTE 'REVOKE ALL ON TABLE public.shop_ratings FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.shop_ratings TO anon';
  EXECUTE 'GRANT SELECT, INSERT, DELETE ON public.shop_ratings TO authenticated';
  EXECUTE 'GRANT UPDATE (score, review, status, hidden_reason, handled_by, handled_at, updated_at) ON public.shop_ratings TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.shop_ratings_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY shop_ratings_select_public ON public.shop_ratings
             FOR SELECT TO anon USING (
               status = ''active'' AND EXISTS (
                 SELECT 1 FROM public.shops s JOIN public.categories c ON c.id = s.category_id
                 WHERE s.id = shop_id AND s.status = ''published'' AND c.status = ''active''
               )
             )';
  EXECUTE 'CREATE POLICY shop_ratings_select_auth ON public.shop_ratings
             FOR SELECT TO authenticated USING (
               (status = ''active'' AND EXISTS (
                 SELECT 1 FROM public.shops s JOIN public.categories c ON c.id = s.category_id
                 WHERE s.id = shop_id AND s.status = ''published'' AND c.status = ''active''
               ))
               OR user_id = auth.uid()
               OR public.is_admin()
             )';
  EXECUTE 'CREATE POLICY shop_ratings_insert_own ON public.shop_ratings
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND status = ''active''
               AND hidden_reason = ''''
               AND handled_by IS NULL
               AND handled_at IS NULL
               AND public.is_account_rating_allowed(auth.uid())
               AND EXISTS (
                 SELECT 1 FROM public.shops s JOIN public.categories c ON c.id = s.category_id
                 WHERE s.id = shop_id AND s.status = ''published'' AND c.status = ''active''
               )
             )';
  EXECUTE 'CREATE POLICY shop_ratings_update_own ON public.shop_ratings
             FOR UPDATE TO authenticated USING (
               user_id = auth.uid() AND status = ''active'' AND public.is_account_rating_allowed(auth.uid())
             )
             WITH CHECK (
               user_id = auth.uid()
               AND status = ''active''
               AND hidden_reason = ''''
               AND handled_by IS NULL
               AND handled_at IS NULL
               AND public.is_account_rating_allowed(auth.uid())
             )';
  EXECUTE 'CREATE POLICY shop_ratings_delete_own ON public.shop_ratings
             FOR DELETE TO authenticated USING (
               user_id = auth.uid() AND status = ''active'' AND public.is_account_rating_allowed(auth.uid())
             )';
  EXECUTE 'CREATE POLICY shop_ratings_admin_all ON public.shop_ratings
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 平台测评：公开可读；仅管理员可写
  EXECUTE 'REVOKE ALL ON TABLE public.admin_shop_ratings FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.admin_shop_ratings TO anon, authenticated';
  EXECUTE 'GRANT INSERT, UPDATE, DELETE ON public.admin_shop_ratings TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.admin_shop_ratings_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY admin_shop_ratings_select_public ON public.admin_shop_ratings
             FOR SELECT TO anon, authenticated USING (
               EXISTS (
                 SELECT 1 FROM public.shops s JOIN public.categories c ON c.id = s.category_id
                 WHERE s.id = shop_id AND s.status = ''published'' AND c.status = ''active''
               ) OR public.is_admin()
             )';
  EXECUTE 'CREATE POLICY admin_shop_ratings_admin_all ON public.admin_shop_ratings
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 审计表与操作日志：仅管理员可读可写（后端服务使用 postgres 连接）
  EXECUTE 'REVOKE ALL ON TABLE public.shop_rating_audit, public.admin_operation_logs, public.user_admin_status FROM anon, authenticated';
  EXECUTE 'GRANT SELECT, INSERT ON public.shop_rating_audit, public.admin_operation_logs TO authenticated';
  EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_admin_status TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.shop_rating_audit_id_seq, public.admin_operation_logs_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY shop_rating_audit_admin_select ON public.shop_rating_audit
             FOR SELECT TO authenticated USING (public.is_admin())';
  EXECUTE 'CREATE POLICY shop_rating_audit_admin_insert ON public.shop_rating_audit
             FOR INSERT TO authenticated WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY admin_operation_logs_admin_select ON public.admin_operation_logs
             FOR SELECT TO authenticated USING (public.is_admin())';
  EXECUTE 'CREATE POLICY admin_operation_logs_admin_insert ON public.admin_operation_logs
             FOR INSERT TO authenticated WITH CHECK (public.is_admin())';
  EXECUTE 'CREATE POLICY user_admin_status_select_own_or_admin ON public.user_admin_status
             FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin())';
  EXECUTE 'CREATE POLICY user_admin_status_admin_all ON public.user_admin_status
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
  EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_shop_ratings TO authenticated';

  -- 普通用户不能直接修改 profiles.can_rate / role（仅管理员或数据库可改）
  EXECUTE 'REVOKE UPDATE (can_rate) ON public.profiles FROM anon, authenticated';
  EXECUTE 'REVOKE UPDATE (role) ON public.profiles FROM anon, authenticated';

  -- 被禁言 / 封禁的账号通过 PostgREST 也不能发帖、评论、投票或发送私信
  EXECUTE 'DROP POLICY IF EXISTS posts_insert_own ON public.posts';
  EXECUTE 'CREATE POLICY posts_insert_own ON public.posts
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND public.is_account_write_allowed(auth.uid())
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
             )';
  EXECUTE 'DROP POLICY IF EXISTS posts_update_own ON public.posts';
  EXECUTE 'CREATE POLICY posts_update_own ON public.posts
             FOR UPDATE TO authenticated USING (user_id = auth.uid() AND public.is_account_write_allowed(auth.uid()))
             WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND public.is_account_write_allowed(auth.uid())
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
               AND public.is_account_write_allowed(auth.uid())
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
               AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.status = ''published'')
             )';
  EXECUTE 'DROP POLICY IF EXISTS post_comments_update_own ON public.post_comments';
  EXECUTE 'CREATE POLICY post_comments_update_own ON public.post_comments
             FOR UPDATE TO authenticated USING (user_id = auth.uid() AND public.is_account_write_allowed(auth.uid()))
             WITH CHECK (
               user_id = auth.uid()
               AND author_id = auth.uid()
               AND status = ''published''
               AND public.is_account_write_allowed(auth.uid())
               AND author_name = COALESCE((
                 SELECT btrim(nickname) FROM public.profiles WHERE id = auth.uid()
               ), '''')
             )';
  EXECUTE 'DROP POLICY IF EXISTS votes_insert_own ON public.votes';
  EXECUTE 'CREATE POLICY votes_insert_own ON public.votes
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid() AND status = ''published'' AND public.is_account_write_allowed(auth.uid())
             )';
  EXECUTE 'DROP POLICY IF EXISTS votes_update_own ON public.votes';
  EXECUTE 'CREATE POLICY votes_update_own ON public.votes
             FOR UPDATE TO authenticated USING (user_id = auth.uid() AND public.is_account_write_allowed(auth.uid()))
             WITH CHECK (
               user_id = auth.uid() AND status = ''published'' AND public.is_account_write_allowed(auth.uid())
             )';
  EXECUTE 'DROP POLICY IF EXISTS vote_records_insert_own ON public.vote_records';
  EXECUTE 'CREATE POLICY vote_records_insert_own ON public.vote_records
             FOR INSERT TO authenticated WITH CHECK (
               user_id = auth.uid()
               AND public.is_account_write_allowed(auth.uid())
               AND EXISTS (SELECT 1 FROM public.votes v WHERE v.id = vote_id AND v.status = ''published'')
               AND EXISTS (
                 SELECT 1 FROM public.vote_options o
                 WHERE o.id = option_id AND o.vote_id = vote_id
               )
             )';
  EXECUTE 'DROP POLICY IF EXISTS messages_insert_participant ON public.messages';
  EXECUTE 'CREATE POLICY messages_insert_participant ON public.messages
             FOR INSERT TO authenticated WITH CHECK (
               sender_id = auth.uid()
               AND public.is_account_write_allowed(auth.uid())
               AND EXISTS (
                 SELECT 1 FROM public.conversation_participants cp
                 WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
               )
             )';
  -- 管理员不能查看私信内容：移除管理员对 messages 的读取 / 操作策略（管理员举报处理由后端服务完成，不返回正文）
  EXECUTE 'DROP POLICY IF EXISTS messages_admin_all ON public.messages';

  -- 帖子：阻止非管理员通过 PostgREST 篡改置顶 / 加精 / 状态 / 过期时间
  EXECUTE 'CREATE OR REPLACE FUNCTION public.enforce_post_moderation_fields()
             RETURNS TRIGGER LANGUAGE plpgsql AS $fn$
             BEGIN
               IF current_user IN (''authenticated'', ''anon'') AND NOT public.is_admin() THEN
                 IF TG_OP = ''INSERT'' THEN
                   IF NEW.is_pinned = TRUE OR NEW.is_featured = TRUE OR NEW.pin_expires_at IS NOT NULL OR NEW.status <> ''published'' THEN
                     RAISE EXCEPTION ''仅管理员可以设置帖子置顶、加精或状态'';
                   END IF;
                 ELSE
                   IF NEW.is_pinned IS DISTINCT FROM OLD.is_pinned
                      OR NEW.is_featured IS DISTINCT FROM OLD.is_featured
                      OR NEW.pin_expires_at IS DISTINCT FROM OLD.pin_expires_at
                      OR NEW.status IS DISTINCT FROM OLD.status THEN
                     RAISE EXCEPTION ''仅管理员可以设置帖子置顶、加精或状态'';
                   END IF;
                 END IF;
               END IF;
               RETURN NEW;
             END;
             $fn$';
  EXECUTE 'DROP TRIGGER IF EXISTS trg_posts_moderation_guard ON public.posts';
  EXECUTE 'CREATE TRIGGER trg_posts_moderation_guard BEFORE INSERT OR UPDATE ON public.posts
             FOR EACH ROW EXECUTE FUNCTION public.enforce_post_moderation_fields()';

  -- 举报：允许登录用户举报他人公开店铺下的 active 评分（不能举报自己的评分）
  EXECUTE 'DROP POLICY IF EXISTS reports_insert_own ON public.reports';
  EXECUTE 'CREATE POLICY reports_insert_own ON public.reports
             FOR INSERT TO authenticated WITH CHECK (
               reporter_id = auth.uid()
               AND status = ''pending''
               AND (
                 target_type IN (''post'', ''comment'')
                 OR (
                   target_type = ''message''
                   AND EXISTS (
                     SELECT 1 FROM public.messages m
                     JOIN public.conversation_participants cp ON cp.conversation_id = m.conversation_id
                     WHERE m.id = target_id AND cp.user_id = auth.uid()
                   )
                 )
                 OR (
                   target_type = ''rating''
                   AND EXISTS (
                     SELECT 1 FROM public.shop_ratings sr
                     JOIN public.shops s ON s.id = sr.shop_id
                     JOIN public.categories c ON c.id = s.category_id
                     WHERE sr.id = target_id
                       AND sr.status = ''active''
                       AND sr.user_id <> auth.uid()
                       AND s.status = ''published''
                       AND c.status = ''active''
                   )
                 )
               )
             )';
END
$$;

COMMIT;
