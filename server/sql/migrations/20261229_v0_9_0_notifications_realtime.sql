-- 校园食集（Campus Eats） v0.9.0 增量 · 功能聚合与消息提醒（通知设置 / 社区公告 / 去重事件 / RLS 收紧）
-- 说明：
--   1. 仅新增表、列、索引与 RLS 策略，不删除、不覆盖现有店铺、榜单、账号、帖子、评论、评价、私信与通知数据；
--   2. notifications 增加 event_key（同一事件去重）、related_uuid（关注等 UUID 关联对象）、extra（跳转附加信息）、read_at；
--   3. 新增 notification_settings（用户可关闭评论 / 点赞 / 回复 / 关注 / 认领 / 公告通知，系统通知不提供关闭字段）；
--   4. 新增 announcements（社区公告发布记录，用于管理后台公告与通知发送记录追踪）；
--   5. 收紧私信 RLS：删除管理员对 conversations / conversation_participants / messages 的读取策略，管理员不能查看普通用户私信；
--   6. 可重复执行，单事务；⚠️ 执行前请务必先执行备份（server/scripts/backup-db.sh 或 pg_dump -Fc）。

BEGIN;

-- ───────────────────────── 1) notifications 增量字段 ─────────────────────────
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS event_key VARCHAR(160) NULL;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS related_uuid UUID NULL;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS extra JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ NULL;

-- 同一用户同一类型同一事件只生成一条通知（event_key 为空的旧数据不受影响）
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_event
  ON public.notifications (user_id, type, event_key)
  WHERE event_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_user_type_created
  ON public.notifications (user_id, type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read
  ON public.notifications (user_id, is_read) WHERE is_read = FALSE;

-- ───────────────────────── 2) 通知设置 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.notification_settings (
  user_id               UUID        PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  comment_enabled       BOOLEAN     NOT NULL DEFAULT TRUE,
  like_enabled          BOOLEAN     NOT NULL DEFAULT TRUE,
  reply_enabled         BOOLEAN     NOT NULL DEFAULT TRUE,
  follow_enabled        BOOLEAN     NOT NULL DEFAULT TRUE,
  merchant_claim_enabled BOOLEAN    NOT NULL DEFAULT TRUE,
  announcement_enabled  BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notification_settings_updated ON public.notification_settings (updated_at DESC);

DROP TRIGGER IF EXISTS trg_notification_settings_updated_at ON public.notification_settings;
CREATE TRIGGER trg_notification_settings_updated_at
  BEFORE UPDATE ON public.notification_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 3) 社区公告 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.announcements (
  id              SERIAL       PRIMARY KEY,
  title           VARCHAR(120) NOT NULL,
  content         TEXT         NOT NULL DEFAULT '',
  created_by      UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  recipient_count INT          NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_announcements_title_not_blank CHECK (char_length(btrim(title)) > 0),
  CONSTRAINT chk_announcements_content_not_blank CHECK (char_length(btrim(content)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_announcements_created ON public.announcements (created_at DESC, id DESC);

-- ───────────────────────── 4) RLS（Supabase anon / authenticated） ─────────────────────────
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

  -- 通知设置：仅本人可读 / 写入；游客无权限；管理员可读（不开放写他人设置）
  EXECUTE 'ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.notification_settings FROM anon, authenticated';
  EXECUTE 'GRANT SELECT, INSERT, UPDATE ON public.notification_settings TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS notification_settings_select_own ON public.notification_settings';
  EXECUTE 'CREATE POLICY notification_settings_select_own ON public.notification_settings
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS notification_settings_insert_own ON public.notification_settings';
  EXECUTE 'CREATE POLICY notification_settings_insert_own ON public.notification_settings
             FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS notification_settings_update_own ON public.notification_settings';
  EXECUTE 'CREATE POLICY notification_settings_update_own ON public.notification_settings
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS notification_settings_admin_select ON public.notification_settings';
  EXECUTE 'CREATE POLICY notification_settings_admin_select ON public.notification_settings
             FOR SELECT TO authenticated USING (public.is_admin())';

  -- 公告：登录用户可读已发布公告；仅管理员可写入
  EXECUTE 'ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.announcements FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.announcements TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.announcements_id_seq TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS announcements_select_authenticated ON public.announcements';
  EXECUTE 'CREATE POLICY announcements_select_authenticated ON public.announcements
             FOR SELECT TO authenticated USING (true)';
  EXECUTE 'DROP POLICY IF EXISTS announcements_admin_all ON public.announcements';
  EXECUTE 'CREATE POLICY announcements_admin_all ON public.announcements
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 站内通知：用户只能读取 / 标记自己的通知；游客无权限；管理员可查看发送记录（来源于 admin_all）
  EXECUTE 'REVOKE ALL ON TABLE public.notifications FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.notifications TO authenticated';
  EXECUTE 'GRANT UPDATE (is_read, read_at) ON public.notifications TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS notifications_select_own ON public.notifications';
  EXECUTE 'CREATE POLICY notifications_select_own ON public.notifications
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS notifications_update_own_read ON public.notifications';
  EXECUTE 'CREATE POLICY notifications_update_own_read ON public.notifications
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (user_id = auth.uid())';
  EXECUTE 'DROP POLICY IF EXISTS notifications_admin_all ON public.notifications';
  EXECUTE 'CREATE POLICY notifications_admin_all ON public.notifications
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 私信 RLS 收紧：管理员不能查看普通用户私信、会话与参与者
  EXECUTE 'DROP POLICY IF EXISTS messages_admin_all ON public.messages';
  EXECUTE 'DROP POLICY IF EXISTS conversations_admin_all ON public.conversations';
  EXECUTE 'DROP POLICY IF EXISTS conversation_participants_admin_all ON public.conversation_participants';
END
$$;

COMMIT;
