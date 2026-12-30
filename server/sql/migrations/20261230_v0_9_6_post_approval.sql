-- 校园食集（Campus Eats） v0.9.6 增量 · 板块级发帖审核
-- 说明：
--   1. posts 新增审核字段（审核说明 / 审核人 / 审核时间），status 增加 pending / rejected 取值；
--   2. 不修改任何现有帖子的状态与内容，不删除数据；
--   3. 可重复执行、单事务；⚠️ 执行前请先备份数据库。

BEGIN;

ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS review_note TEXT NOT NULL DEFAULT '';
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS reviewed_by UUID NULL;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_posts_reviewed_by'
  ) THEN
    ALTER TABLE public.posts
      ADD CONSTRAINT fk_posts_reviewed_by FOREIGN KEY (reviewed_by)
      REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END
$$;

-- 扩展帖子状态约束：published / hidden / pending（待审核）/ rejected（已驳回）
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'posts_status_check') THEN
    ALTER TABLE public.posts DROP CONSTRAINT posts_status_check;
  END IF;
  ALTER TABLE public.posts
    ADD CONSTRAINT posts_status_check
    CHECK (status IN ('published', 'hidden', 'pending', 'rejected'));
END
$$;

-- 待审核队列与板块内审核状态查询
CREATE INDEX IF NOT EXISTS idx_posts_status_board_created
  ON public.posts (status, board_id, created_at DESC);

COMMIT;
