-- 校园食集（Campus Eats） v0.9.5 增量 · 帖子板块
-- 说明：
--   1. 新增 post_boards（板块）与 posts.board_id / posts.board_name_snapshot；
--   2. 默认创建一个「校园闲聊」板块并把历史帖子归入，历史帖子保留原板块名称快照；
--   3. 不删除、不改写现有帖子、评论、投票、店铺与评价数据；
--   4. 可重复执行、单事务；⚠️ 执行前请先备份数据库。

BEGIN;

-- ───────────────────────── 1) 板块表 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.post_boards (
  id               SERIAL       PRIMARY KEY,
  name             VARCHAR(40)  NOT NULL,
  description      VARCHAR(200) NOT NULL DEFAULT '',
  icon             VARCHAR(40)  NOT NULL DEFAULT 'chat',
  sort_order       INT          NOT NULL DEFAULT 0,
  status           VARCHAR(10)  NOT NULL DEFAULT 'active'
                   CHECK (status IN ('active', 'inactive')),
  require_approval BOOLEAN      NOT NULL DEFAULT FALSE,
  created_by       UUID         NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_post_boards_name CHECK (char_length(btrim(name)) BETWEEN 1 AND 40)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_post_boards_name
  ON public.post_boards (lower(btrim(name)));
CREATE INDEX IF NOT EXISTS idx_post_boards_status_sort
  ON public.post_boards (status, sort_order ASC, id ASC);

DROP TRIGGER IF EXISTS trg_post_boards_updated_at ON public.post_boards;
CREATE TRIGGER trg_post_boards_updated_at
  BEFORE UPDATE ON public.post_boards
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ───────────────────────── 2) posts 增加板块字段 ─────────────────────────
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS board_id INT NULL;
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS board_name_snapshot VARCHAR(40) NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_posts_board'
  ) THEN
    ALTER TABLE public.posts
      ADD CONSTRAINT fk_posts_board FOREIGN KEY (board_id)
      REFERENCES public.post_boards(id) ON DELETE SET NULL;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_posts_board_created
  ON public.posts (board_id, created_at DESC);

-- ───────────────────────── 3) 默认板块与历史帖子归属 ─────────────────────────
DO $$
DECLARE
  v_board_id INT;
  v_board_name VARCHAR(40) := '校园闲聊';
BEGIN
  SELECT id INTO v_board_id FROM public.post_boards ORDER BY sort_order ASC, id ASC LIMIT 1;
  IF v_board_id IS NULL THEN
    INSERT INTO public.post_boards (name, description, icon, sort_order, status, require_approval)
    VALUES (v_board_name, '校园日常、吃饭搭子与随手分享', 'chat', 1, 'active', FALSE)
    RETURNING id INTO v_board_id;
  ELSE
    SELECT name INTO v_board_name FROM public.post_boards WHERE id = v_board_id;
  END IF;

  -- 历史帖子归入默认板块，并写入当时的板块名称快照（保留原名称，不随板块改名变化）
  UPDATE public.posts
     SET board_id = v_board_id,
         board_name_snapshot = CASE
           WHEN board_name_snapshot IS NULL OR board_name_snapshot = '' THEN v_board_name
           ELSE board_name_snapshot
         END
   WHERE board_id IS NULL;
END
$$;

-- ───────────────────────── 4) RLS（Supabase anon / authenticated） ─────────────────────────
DO $$
DECLARE
  has_roles BOOLEAN;
BEGIN
  SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') INTO has_roles;
  IF NOT has_roles THEN
    RAISE NOTICE '未检测到 Supabase anon/authenticated 角色，跳过 post_boards RLS';
    RETURN;
  END IF;

  EXECUTE 'ALTER TABLE public.post_boards ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.post_boards FROM anon, authenticated';
  -- 公开只读启用板块；写入仅管理员（由后端服务与管理接口完成）
  EXECUTE 'GRANT SELECT ON public.post_boards TO anon, authenticated';
  EXECUTE 'DROP POLICY IF EXISTS post_boards_select_active ON public.post_boards';
  EXECUTE 'CREATE POLICY post_boards_select_active ON public.post_boards FOR SELECT TO anon, authenticated USING (status = ''active'')';
  EXECUTE 'DROP POLICY IF EXISTS post_boards_admin_select ON public.post_boards';
  EXECUTE 'CREATE POLICY post_boards_admin_select ON public.post_boards FOR SELECT TO authenticated USING (public.is_admin())';
END
$$;

COMMIT;
