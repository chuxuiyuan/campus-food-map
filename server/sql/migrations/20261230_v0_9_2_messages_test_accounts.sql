-- 校园食集（Campus Eats） v0.9.2 增量 · 站内短信补全与测试账号删除
-- 说明：
--   1. 仅新增列、表、索引与 RLS 策略，不删除、不覆盖现有店铺、榜单、账号、帖子、评论、评分、通知、举报与私信数据；
--   2. profiles.is_test_account：明确标记的测试账号才允许管理员物理删除，正式用户默认 FALSE；
--   3. reports.handle_note：举报处理说明（仅用户可见的处理结果说明，不保存管理员内部备注）；
--   4. rating_appeals：用户对隐藏 / 删除评价的申诉与管理员处理记录；
--   5. account_deletion_logs / account_deletion_backups：测试账号删除审计与删除前完整备份（仅后端可访问备份内容）；
--   6. 可重复执行，单事务；⚠️ 执行前请务必先执行备份（server/scripts/backup-db.sh 或 pg_dump -Fc）。

BEGIN;

-- ───────────────────────── 1) 账号测试标记 ─────────────────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_test_account BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_profiles_is_test_account
  ON public.profiles (is_test_account) WHERE is_test_account = TRUE;

-- ───────────────────────── 2) 举报处理说明 ─────────────────────────
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS handle_note TEXT NOT NULL DEFAULT '';

-- ───────────────────────── 3) 评分申诉 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.rating_appeals (
  id            BIGSERIAL    PRIMARY KEY,
  rating_id     BIGINT       NOT NULL REFERENCES public.shop_ratings(id) ON DELETE CASCADE,
  user_id       UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason        TEXT         NOT NULL,
  status        VARCHAR(20)  NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'approved', 'rejected')),
  review_note   TEXT         NOT NULL DEFAULT '',
  handled_by    UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  handled_at    TIMESTAMPTZ  NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_rating_appeals_reason_not_blank CHECK (char_length(btrim(reason)) > 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_rating_appeals_pending
  ON public.rating_appeals (rating_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_rating_appeals_user_created
  ON public.rating_appeals (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rating_appeals_status_created
  ON public.rating_appeals (status, created_at DESC, id DESC);

DROP TRIGGER IF EXISTS trg_rating_appeals_updated_at ON public.rating_appeals;
CREATE TRIGGER trg_rating_appeals_updated_at
  BEFORE UPDATE ON public.rating_appeals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 4) 测试账号删除审计与备份 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.account_deletion_logs (
  id              BIGSERIAL    PRIMARY KEY,
  admin_id        UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  target_user_id  UUID         NOT NULL,
  target_nickname VARCHAR(120) NOT NULL DEFAULT '',
  target_role     VARCHAR(20)  NOT NULL DEFAULT 'user',
  mode            VARCHAR(20)  NOT NULL DEFAULT 'single'
                  CHECK (mode IN ('single', 'batch')),
  reason          TEXT         NOT NULL,
  impact          JSONB        NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_account_deletion_logs_reason_not_blank CHECK (char_length(btrim(reason)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_account_deletion_logs_created
  ON public.account_deletion_logs (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_account_deletion_logs_target
  ON public.account_deletion_logs (target_user_id);

CREATE TABLE IF NOT EXISTS public.account_deletion_backups (
  id             BIGSERIAL   PRIMARY KEY,
  log_id         BIGINT      NOT NULL REFERENCES public.account_deletion_logs(id) ON DELETE CASCADE,
  target_user_id UUID        NOT NULL,
  snapshot       JSONB       NOT NULL DEFAULT '{}'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_account_deletion_backups_log
  ON public.account_deletion_backups (log_id);

-- ───────────────────────── 5) RLS（Supabase anon / authenticated） ─────────────────────────
DO $$
DECLARE
  has_roles BOOLEAN;
  has_auth BOOLEAN;
BEGIN
  SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') INTO has_roles;
  SELECT to_regclass('auth.users') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'auth' AND p.proname = 'uid'
     ) INTO has_auth;

  IF NOT has_roles OR NOT has_auth THEN
    RAISE NOTICE '未检测到 Supabase anon/authenticated 角色或 auth.uid()，跳过 RLS 策略配置';
    RETURN;
  END IF;

  -- 评分申诉：用户只能读取 / 提交自己的申诉；管理员可查看与处理
  EXECUTE 'ALTER TABLE public.rating_appeals ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.rating_appeals FROM anon, authenticated';
  EXECUTE 'GRANT SELECT, INSERT ON public.rating_appeals TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.rating_appeals_id_seq TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS rating_appeals_select_own ON public.rating_appeals';
  EXECUTE 'CREATE POLICY rating_appeals_select_own ON public.rating_appeals
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS rating_appeals_insert_own ON public.rating_appeals';
  EXECUTE 'CREATE POLICY rating_appeals_insert_own ON public.rating_appeals
             FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS rating_appeals_admin_select ON public.rating_appeals';
  EXECUTE 'CREATE POLICY rating_appeals_admin_select ON public.rating_appeals
             FOR SELECT TO authenticated USING (public.is_admin())';
  EXECUTE 'DROP POLICY IF EXISTS rating_appeals_admin_update ON public.rating_appeals';
  EXECUTE 'CREATE POLICY rating_appeals_admin_update ON public.rating_appeals
             FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 测试账号删除记录：仅管理员可读；游客与普通用户无权限
  EXECUTE 'ALTER TABLE public.account_deletion_logs ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.account_deletion_logs FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.account_deletion_logs TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS account_deletion_logs_admin_select ON public.account_deletion_logs';
  EXECUTE 'CREATE POLICY account_deletion_logs_admin_select ON public.account_deletion_logs
             FOR SELECT TO authenticated USING (public.is_admin())';

  -- 删除前备份快照：禁止客户端读取，仅后端服务可访问
  EXECUTE 'ALTER TABLE public.account_deletion_backups ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.account_deletion_backups FROM anon, authenticated';
END
$$;

COMMIT;
