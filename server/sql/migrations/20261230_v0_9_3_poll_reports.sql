-- 校园食集（Campus Eats） v0.9.3 增量 · 社区投票举报与后台处理
-- 说明：
--   1. 新增 polls / poll_options / poll_votes / poll_reports 四张表与索引、RLS 策略；
--   2. 保留旧的 votes / vote_options / vote_records 表与历史数据（不删除、不改写），并将已有数据幂等复制到新表；
--   3. 不删除、不覆盖现有帖子、评论、店铺、评价与投票数据；
--   4. 可重复执行，单事务；⚠️ 执行前请务必先备份数据库（server/scripts/backup-db.sh 或 pg_dump -Fc）。

BEGIN;

-- ───────────────────────── 1) 投票主表 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.polls (
  id         SERIAL       PRIMARY KEY,
  post_id    INT          NULL REFERENCES public.posts(id) ON DELETE SET NULL,
  user_id    UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title      VARCHAR(200) NOT NULL,
  status     VARCHAR(20)  NOT NULL DEFAULT 'published'
             CHECK (status IN ('published', 'hidden')),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_polls_title_not_blank CHECK (char_length(btrim(title)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_polls_post ON public.polls (post_id);
CREATE INDEX IF NOT EXISTS idx_polls_status_created ON public.polls (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_polls_user ON public.polls (user_id);
DROP TRIGGER IF EXISTS trg_polls_updated_at ON public.polls;
CREATE TRIGGER trg_polls_updated_at
  BEFORE UPDATE ON public.polls
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 2) 投票选项 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.poll_options (
  id         SERIAL       PRIMARY KEY,
  poll_id    INT          NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  text       VARCHAR(200) NOT NULL,
  sort       INT          NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_poll_options_text_not_blank CHECK (char_length(btrim(text)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_poll_options_poll_sort ON public.poll_options (poll_id, sort, id);

-- ───────────────────────── 3) 投票记录 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.poll_votes (
  id         SERIAL      PRIMARY KEY,
  poll_id    INT         NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  option_id  INT         NOT NULL REFERENCES public.poll_options(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_poll_vote_user_poll UNIQUE (user_id, poll_id)
);
CREATE INDEX IF NOT EXISTS idx_poll_votes_poll ON public.poll_votes (poll_id);
CREATE INDEX IF NOT EXISTS idx_poll_votes_option ON public.poll_votes (option_id);

-- ───────────────────────── 4) 投票举报工单 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.poll_reports (
  id              BIGSERIAL    PRIMARY KEY,
  poll_id         INT          NULL REFERENCES public.polls(id) ON DELETE SET NULL,
  option_id       INT          NULL REFERENCES public.poll_options(id) ON DELETE SET NULL,
  target_type     VARCHAR(20)  NOT NULL
                  CHECK (target_type IN ('poll', 'option', 'post', 'comment')),
  target_id       INT          NOT NULL,
  reporter_id     UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason_type     VARCHAR(30)  NOT NULL
                  CHECK (reason_type IN ('spam', 'false_info', 'violation', 'malicious_inducement', 'personal_attack', 'other')),
  reason          VARCHAR(500) NOT NULL DEFAULT '',
  status          VARCHAR(20)  NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'accepted', 'resolved', 'rejected')),
  handle_note     TEXT         NOT NULL DEFAULT '',
  handled_by      UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  handled_at      TIMESTAMPTZ  NULL,
  target_snapshot JSONB        NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_poll_reports_reason CHECK (reason_type <> 'other' OR char_length(btrim(reason)) > 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_poll_reports_active_user_target
  ON public.poll_reports (reporter_id, target_type, target_id)
  WHERE status IN ('pending', 'accepted');
CREATE INDEX IF NOT EXISTS idx_poll_reports_status_created
  ON public.poll_reports (status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_poll_reports_poll
  ON public.poll_reports (poll_id);
CREATE INDEX IF NOT EXISTS idx_poll_reports_reporter
  ON public.poll_reports (reporter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_poll_reports_target
  ON public.poll_reports (target_type, target_id);
DROP TRIGGER IF EXISTS trg_poll_reports_updated_at ON public.poll_reports;
CREATE TRIGGER trg_poll_reports_updated_at
  BEFORE UPDATE ON public.poll_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 5) 迁移旧投票数据（仅复制，不删除旧表） ─────────────────────────
DO $$
BEGIN
  IF to_regclass('public.votes') IS NOT NULL THEN
    INSERT INTO public.polls (id, post_id, user_id, title, status, created_at, updated_at)
    SELECT id, post_id, user_id, title,
           CASE WHEN status IN ('published', 'hidden') THEN status ELSE 'published' END,
           created_at, updated_at
    FROM public.votes
    ON CONFLICT (id) DO NOTHING;
    PERFORM setval('public.polls_id_seq',
      GREATEST((SELECT COALESCE(MAX(id), 0) FROM public.polls), 1),
      (SELECT COUNT(*) > 0 FROM public.polls));
  END IF;

  IF to_regclass('public.vote_options') IS NOT NULL THEN
    INSERT INTO public.poll_options (id, poll_id, text, sort, created_at)
    SELECT id, vote_id, text, sort, created_at
    FROM public.vote_options
    ON CONFLICT (id) DO NOTHING;
    PERFORM setval('public.poll_options_id_seq',
      GREATEST((SELECT COALESCE(MAX(id), 0) FROM public.poll_options), 1),
      (SELECT COUNT(*) > 0 FROM public.poll_options));
  END IF;

  IF to_regclass('public.vote_records') IS NOT NULL THEN
    INSERT INTO public.poll_votes (id, poll_id, option_id, user_id, created_at)
    SELECT id, vote_id, option_id, user_id, created_at
    FROM public.vote_records
    ON CONFLICT DO NOTHING;
    PERFORM setval('public.poll_votes_id_seq',
      GREATEST((SELECT COALESCE(MAX(id), 0) FROM public.poll_votes), 1),
      (SELECT COUNT(*) > 0 FROM public.poll_votes));
  END IF;
END
$$;

-- ───────────────────────── 6) RLS（Supabase anon / authenticated） ─────────────────────────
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
    RAISE NOTICE '未检测到 Supabase anon/authenticated 角色或 auth.uid()，跳过投票举报 RLS 策略配置';
    RETURN;
  END IF;

  -- 投票主表：游客只读 published；登录用户可读 published / 自己的投票；管理员全部
  EXECUTE 'ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.polls FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.polls TO anon, authenticated';
  EXECUTE 'GRANT INSERT, UPDATE, DELETE ON public.polls TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.polls_id_seq TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS polls_select_public ON public.polls';
  EXECUTE 'CREATE POLICY polls_select_public ON public.polls FOR SELECT TO anon USING (status = ''published'')';
  EXECUTE 'DROP POLICY IF EXISTS polls_select_auth ON public.polls';
  EXECUTE 'CREATE POLICY polls_select_auth ON public.polls FOR SELECT TO authenticated USING (status = ''published'' OR user_id = auth.uid() OR public.is_admin())';
  EXECUTE 'DROP POLICY IF EXISTS polls_insert_own ON public.polls';
  EXECUTE 'CREATE POLICY polls_insert_own ON public.polls FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND status = ''published'')';
  EXECUTE 'DROP POLICY IF EXISTS polls_update_own ON public.polls';
  EXECUTE 'CREATE POLICY polls_update_own ON public.polls FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS polls_delete_own ON public.polls';
  EXECUTE 'CREATE POLICY polls_delete_own ON public.polls FOR DELETE TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS polls_admin_all ON public.polls';
  EXECUTE 'CREATE POLICY polls_admin_all ON public.polls FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 投票选项：游客只读 published 投票的选项；管理员全部
  EXECUTE 'ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.poll_options FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.poll_options TO anon, authenticated';
  EXECUTE 'GRANT INSERT, UPDATE, DELETE ON public.poll_options TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.poll_options_id_seq TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS poll_options_select_public ON public.poll_options';
  EXECUTE 'CREATE POLICY poll_options_select_public ON public.poll_options FOR SELECT TO anon USING (
     EXISTS (SELECT 1 FROM public.polls p WHERE p.id = poll_id AND p.status = ''published'')
   )';
  EXECUTE 'DROP POLICY IF EXISTS poll_options_select_auth ON public.poll_options';
  EXECUTE 'CREATE POLICY poll_options_select_auth ON public.poll_options FOR SELECT TO authenticated USING (
     EXISTS (SELECT 1 FROM public.polls p WHERE p.id = poll_id AND (p.status = ''published'' OR p.user_id = auth.uid()))
     OR public.is_admin()
   )';
  EXECUTE 'DROP POLICY IF EXISTS poll_options_write_own ON public.poll_options';
  EXECUTE 'CREATE POLICY poll_options_write_own ON public.poll_options FOR ALL TO authenticated USING (
     EXISTS (SELECT 1 FROM public.polls p WHERE p.id = poll_id AND p.user_id = auth.uid())
   ) WITH CHECK (
     EXISTS (SELECT 1 FROM public.polls p WHERE p.id = poll_id AND p.user_id = auth.uid())
   )';
  EXECUTE 'DROP POLICY IF EXISTS poll_options_admin_all ON public.poll_options';
  EXECUTE 'CREATE POLICY poll_options_admin_all ON public.poll_options FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 投票记录：仅本人可读自己的投票；游客不可写；管理员全部
  EXECUTE 'ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.poll_votes FROM anon, authenticated';
  EXECUTE 'GRANT SELECT, INSERT ON public.poll_votes TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.poll_votes_id_seq TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS poll_votes_select_own ON public.poll_votes';
  EXECUTE 'CREATE POLICY poll_votes_select_own ON public.poll_votes FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS poll_votes_insert_own ON public.poll_votes';
  EXECUTE 'CREATE POLICY poll_votes_insert_own ON public.poll_votes FOR INSERT TO authenticated WITH CHECK (
     user_id = auth.uid()
     AND EXISTS (
       SELECT 1 FROM public.poll_options o
       JOIN public.polls p ON p.id = o.poll_id
       WHERE o.id = option_id AND o.poll_id = poll_id AND p.status = ''published''
     )
   )';
  EXECUTE 'DROP POLICY IF EXISTS poll_votes_admin_all ON public.poll_votes';
  EXECUTE 'CREATE POLICY poll_votes_admin_all ON public.poll_votes FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 投票举报：用户只能查看 / 提交自己的举报；不能伪造状态、处理结果或管理员字段；管理员全部
  EXECUTE 'ALTER TABLE public.poll_reports ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.poll_reports FROM anon, authenticated';
  EXECUTE 'GRANT SELECT, INSERT ON public.poll_reports TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.poll_reports_id_seq TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS poll_reports_select_own ON public.poll_reports';
  EXECUTE 'CREATE POLICY poll_reports_select_own ON public.poll_reports FOR SELECT TO authenticated USING (reporter_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS poll_reports_insert_own ON public.poll_reports';
  EXECUTE 'CREATE POLICY poll_reports_insert_own ON public.poll_reports FOR INSERT TO authenticated WITH CHECK (
     reporter_id = auth.uid()
     AND status = ''pending''
     AND handle_note = ''''
     AND handled_by IS NULL
     AND handled_at IS NULL
   )';
  EXECUTE 'DROP POLICY IF EXISTS poll_reports_admin_select ON public.poll_reports';
  EXECUTE 'CREATE POLICY poll_reports_admin_select ON public.poll_reports FOR SELECT TO authenticated USING (public.is_admin())';
  EXECUTE 'DROP POLICY IF EXISTS poll_reports_admin_update ON public.poll_reports';
  EXECUTE 'CREATE POLICY poll_reports_admin_update ON public.poll_reports FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';
END
$$;

COMMIT;
