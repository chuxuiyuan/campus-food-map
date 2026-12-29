-- 校园食集（Campus Eats） v0.8.0 · 私信 / 关注 / 商家认领 / 站内通知 / 社区增强
-- 说明：
--   1. 仅新增表、列、索引、约束与 RLS 策略，不删除、不覆盖现有店铺、榜单、账号、帖子与评论数据；
--   2. 帖子新增 images / category / is_pinned / is_featured；举报支持 target_type = 'message'；
--   3. 新增 conversations / conversation_participants / messages / user_follows / shop_claims / notifications；
--   4. 可重复执行，单事务；⚠️ 执行前请务必先执行备份：
--        pg_dump -Fc "$DATABASE_URL" -f backup-before-v0.8.0.dump
--   5. 本地测试可使用 server/scripts/backup-db.sh（需配置本地数据库连接参数）。

BEGIN;

-- ───────────────────────── 1) 帖子增强 ─────────────────────────
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS images TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS category VARCHAR(20) NOT NULL DEFAULT 'food';
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_posts_category'
  ) THEN
    ALTER TABLE public.posts DROP CONSTRAINT chk_posts_category;
  END IF;
  ALTER TABLE public.posts
    ADD CONSTRAINT chk_posts_category CHECK (category IN ('food', 'shop', 'help'));
END
$$;

CREATE INDEX IF NOT EXISTS idx_posts_category_created ON public.posts (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_pinned_created ON public.posts (is_pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_featured ON public.posts (is_featured) WHERE is_featured = TRUE;

-- ───────────────────────── 2) 举报支持私信 ─────────────────────────
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_target_type_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_target_type_check CHECK (target_type IN ('post', 'comment', 'message'));
CREATE INDEX IF NOT EXISTS idx_reports_target_message ON public.reports (target_type, target_id)
  WHERE target_type = 'message';

-- ───────────────────────── 3) 私信 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.conversations (
  id         SERIAL      PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.conversation_participants (
  conversation_id INT         NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id         UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_read_at    TIMESTAMPTZ NULL,
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_conversation_participants_user ON public.conversation_participants (user_id);

CREATE TABLE IF NOT EXISTS public.messages (
  id              SERIAL      PRIMARY KEY,
  conversation_id INT         NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id       UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content         TEXT        NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_read         BOOLEAN     NOT NULL DEFAULT FALSE,
  CONSTRAINT chk_messages_content_not_blank CHECK (char_length(btrim(content)) > 0),
  CONSTRAINT chk_messages_content_length CHECK (char_length(content) <= 2000)
);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON public.messages (conversation_id, created_at ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON public.messages (sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_unread ON public.messages (conversation_id, is_read) WHERE is_read = FALSE;

-- 一个会话最多包含两个参与者
CREATE OR REPLACE FUNCTION public.enforce_conversation_participants_limit()
RETURNS TRIGGER AS $$
BEGIN
  IF (
    SELECT COUNT(*) FROM public.conversation_participants
    WHERE conversation_id = NEW.conversation_id
  ) >= 2 THEN
    RAISE EXCEPTION '一个会话最多包含两个参与者';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_conversation_participants_limit ON public.conversation_participants;
CREATE TRIGGER trg_conversation_participants_limit
  BEFORE INSERT ON public.conversation_participants
  FOR EACH ROW EXECUTE FUNCTION public.enforce_conversation_participants_limit();

-- ───────────────────────── 4) 关注 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.user_follows (
  id           SERIAL      PRIMARY KEY,
  follower_id  UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_user_follows_follower_following UNIQUE (follower_id, following_id),
  CONSTRAINT chk_user_follows_not_self CHECK (follower_id <> following_id)
);
CREATE INDEX IF NOT EXISTS idx_user_follows_following ON public.user_follows (following_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_follows_follower ON public.user_follows (follower_id, created_at DESC);

-- ───────────────────────── 5) 商家认领 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.shop_claims (
  id           SERIAL       PRIMARY KEY,
  shop_id      INT          NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  applicant_id UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  contact      VARCHAR(100) NOT NULL,
  reason       TEXT         NOT NULL DEFAULT '',
  status       VARCHAR(20)  NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'approved', 'rejected', 'revoked')),
  review_note  TEXT         NOT NULL DEFAULT '',
  reviewed_by  UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at  TIMESTAMPTZ  NULL,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_shop_claims_contact_not_blank CHECK (char_length(btrim(contact)) > 0),
  CONSTRAINT chk_shop_claims_reason_not_blank CHECK (char_length(btrim(reason)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_shop_claims_status_created ON public.shop_claims (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_claims_shop ON public.shop_claims (shop_id);
CREATE INDEX IF NOT EXISTS idx_shop_claims_applicant ON public.shop_claims (applicant_id, created_at DESC);
-- 每个店铺只能有一个 approved 认领记录
CREATE UNIQUE INDEX IF NOT EXISTS uq_shop_claims_one_approved
  ON public.shop_claims (shop_id) WHERE status = 'approved';
-- 同一用户对同一店铺不能同时存在多个有效（pending / approved）认领
CREATE UNIQUE INDEX IF NOT EXISTS uq_shop_claims_active_applicant
  ON public.shop_claims (shop_id, applicant_id) WHERE status IN ('pending', 'approved');

-- RLS 策略中判断店铺是否已有 approved 认领（SECURITY DEFINER 避免受 shop_claims 自身 RLS 影响）
CREATE OR REPLACE FUNCTION public.has_approved_shop_claim(target_shop_id INT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.shop_claims
    WHERE shop_id = target_shop_id AND status = 'approved'
  )
$$;

-- ───────────────────────── 6) 站内通知 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.notifications (
  id           SERIAL       PRIMARY KEY,
  user_id      UUID         NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type         VARCHAR(40)  NOT NULL,
  title        VARCHAR(120) NOT NULL,
  content      TEXT         NOT NULL DEFAULT '',
  related_type VARCHAR(30)  NULL,
  related_id   INT          NULL,
  is_read      BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON public.notifications (user_id, is_read) WHERE is_read = FALSE;

-- ───────────────────────── 7) 更新时间触发器 ─────────────────────────
DROP TRIGGER IF EXISTS trg_conversations_updated_at ON public.conversations;
CREATE TRIGGER trg_conversations_updated_at BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_shop_claims_updated_at ON public.shop_claims;
CREATE TRIGGER trg_shop_claims_updated_at BEFORE UPDATE ON public.shop_claims
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 8) Supabase auth.users 外键（本地无 auth schema 时自动跳过） ─────────────────────────
DO $$
BEGIN
  IF to_regclass('auth.users') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_messages_sender_auth_user') THEN
      ALTER TABLE public.messages
        ADD CONSTRAINT fk_messages_sender_auth_user
        FOREIGN KEY (sender_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_conversation_participants_user_auth_user') THEN
      ALTER TABLE public.conversation_participants
        ADD CONSTRAINT fk_conversation_participants_user_auth_user
        FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_user_follows_follower_auth_user') THEN
      ALTER TABLE public.user_follows
        ADD CONSTRAINT fk_user_follows_follower_auth_user
        FOREIGN KEY (follower_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_user_follows_following_auth_user') THEN
      ALTER TABLE public.user_follows
        ADD CONSTRAINT fk_user_follows_following_auth_user
        FOREIGN KEY (following_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_shop_claims_applicant_auth_user') THEN
      ALTER TABLE public.shop_claims
        ADD CONSTRAINT fk_shop_claims_applicant_auth_user
        FOREIGN KEY (applicant_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_shop_claims_reviewed_by_auth_user') THEN
      ALTER TABLE public.shop_claims
        ADD CONSTRAINT fk_shop_claims_reviewed_by_auth_user
        FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_notifications_user_auth_user') THEN
      ALTER TABLE public.notifications
        ADD CONSTRAINT fk_notifications_user_auth_user
        FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    END IF;
  END IF;
END
$$;

-- ───────────────────────── 9) RLS 策略（仅 Supabase 角色与 auth schema 存在时执行） ─────────────────────────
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
    RAISE NOTICE '未检测到 Supabase anon/authenticated 角色，跳过 v0.8 RLS 策略配置';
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
    RAISE NOTICE '未检测到 Supabase auth schema（auth.users / auth.uid），跳过 v0.8 RLS 策略配置';
    RETURN;
  END IF;

  FOREACH tbl IN ARRAY ARRAY[
    'conversations', 'conversation_participants', 'messages',
    'user_follows', 'shop_claims', 'notifications'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    FOR pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;
  END LOOP;

  -- 私信：只有参与者可以读取会话、参与者与消息；消息 sender_id 必须为当前登录用户
  EXECUTE 'REVOKE ALL ON TABLE public.conversations, public.conversation_participants, public.messages FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.conversations, public.conversation_participants, public.messages TO authenticated';
  EXECUTE 'GRANT INSERT ON public.messages TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.messages_id_seq TO authenticated';
  EXECUTE 'GRANT UPDATE (is_read) ON public.messages TO authenticated';
  EXECUTE 'GRANT UPDATE (last_read_at) ON public.conversation_participants TO authenticated';

  EXECUTE 'CREATE POLICY conversations_select_participant ON public.conversations
             FOR SELECT TO authenticated USING (EXISTS (
               SELECT 1 FROM public.conversation_participants cp
               WHERE cp.conversation_id = conversations.id AND cp.user_id = auth.uid()
             ))';
  EXECUTE 'CREATE POLICY conversations_admin_all ON public.conversations
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  EXECUTE 'CREATE POLICY conversation_participants_select_own ON public.conversation_participants
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY conversation_participants_update_own_last_read ON public.conversation_participants
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY conversation_participants_admin_all ON public.conversation_participants
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  EXECUTE 'CREATE POLICY messages_select_participant ON public.messages
             FOR SELECT TO authenticated USING (EXISTS (
               SELECT 1 FROM public.conversation_participants cp
               WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
             ))';
  EXECUTE 'CREATE POLICY messages_insert_participant ON public.messages
             FOR INSERT TO authenticated WITH CHECK (
               sender_id = auth.uid()
               AND EXISTS (
                 SELECT 1 FROM public.conversation_participants cp
                 WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
               )
             )';
  EXECUTE 'CREATE POLICY messages_update_read_participant ON public.messages
             FOR UPDATE TO authenticated USING (EXISTS (
               SELECT 1 FROM public.conversation_participants cp
               WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
             )) WITH CHECK (EXISTS (
               SELECT 1 FROM public.conversation_participants cp
               WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
             ))';
  EXECUTE 'CREATE POLICY messages_admin_all ON public.messages
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 关注：公开可查看关注/粉丝列表；用户只能增删自己的关注关系；管理员可管理
  EXECUTE 'GRANT SELECT ON public.user_follows TO anon, authenticated';
  EXECUTE 'GRANT INSERT, DELETE ON public.user_follows TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.user_follows_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY user_follows_select_public ON public.user_follows
             FOR SELECT TO anon, authenticated USING (true)';
  EXECUTE 'CREATE POLICY user_follows_insert_own ON public.user_follows
             FOR INSERT TO authenticated WITH CHECK (
               follower_id = auth.uid() AND follower_id <> following_id
             )';
  EXECUTE 'CREATE POLICY user_follows_delete_own ON public.user_follows
             FOR DELETE TO authenticated USING (follower_id = auth.uid())';
  EXECUTE 'CREATE POLICY user_follows_admin_all ON public.user_follows
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 商家认领：用户只能查看自己的申请；只能提交 pending 申请；管理员可查看与审核全部
  EXECUTE 'REVOKE ALL ON TABLE public.shop_claims FROM anon, authenticated';
  EXECUTE 'GRANT SELECT, INSERT ON public.shop_claims TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.shop_claims_id_seq TO authenticated';
  EXECUTE 'CREATE POLICY shop_claims_select_own ON public.shop_claims
             FOR SELECT TO authenticated USING (applicant_id = auth.uid() OR public.is_admin())';
  EXECUTE 'CREATE POLICY shop_claims_insert_own_pending ON public.shop_claims
             FOR INSERT TO authenticated WITH CHECK (
               applicant_id = auth.uid()
               AND status = ''pending''
               AND review_note = ''''
               AND reviewed_by IS NULL
               AND reviewed_at IS NULL
               AND EXISTS (
                 SELECT 1 FROM public.shops s
                 JOIN public.categories c ON c.id = s.category_id
                 WHERE s.id = shop_id AND s.status = ''published'' AND c.status = ''active''
               )
               AND NOT public.has_approved_shop_claim(shop_id)
             )';
  EXECUTE 'CREATE POLICY shop_claims_admin_all ON public.shop_claims
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 站内通知：用户只能读取和标记自己的通知；管理员可管理全部
  EXECUTE 'REVOKE ALL ON TABLE public.notifications FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.notifications TO authenticated';
  EXECUTE 'GRANT UPDATE (is_read) ON public.notifications TO authenticated';
  EXECUTE 'CREATE POLICY notifications_select_own ON public.notifications
             FOR SELECT TO authenticated USING (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY notifications_update_own_read ON public.notifications
             FOR UPDATE TO authenticated USING (user_id = auth.uid())
             WITH CHECK (user_id = auth.uid())';
  EXECUTE 'CREATE POLICY notifications_admin_all ON public.notifications
             FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())';

  -- 举报：私信举报仅允许会话参与者提交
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
               )
             )';

  -- 补充：通知可插入（非管理员无 INSERT 策略会被 RLS 拒绝，管理员可写入）；商家认领仅开放 UPDATE（非管理员无策略会被 RLS 拒绝）
  EXECUTE 'GRANT INSERT ON public.notifications TO authenticated';
  EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.notifications_id_seq TO authenticated';
  EXECUTE 'GRANT UPDATE ON public.shop_claims TO authenticated';
  EXECUTE 'REVOKE ALL ON FUNCTION public.has_approved_shop_claim(INT) FROM PUBLIC';
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.has_approved_shop_claim(INT) TO authenticated';
END
$$;

COMMIT;
