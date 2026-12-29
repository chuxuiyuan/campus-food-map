-- 校园食集（Campus Eats） v0.9.4 增量 · 性能优化（评分汇总预计算 + 高频查询索引）
-- 说明：
--   1. 新增 shop_rating_stats 评分汇总表，由触发器在 shop_ratings 变更时增量维护，
--      列表 / 详情 / 评分汇总接口改为读取该表，避免每次请求对 shop_ratings 做 COUNT + AVG 聚合；
--   2. 补充高频查询缺少的索引（通知未读分组、私信未读、店铺投票、举报工单、评价申诉等）；
--   3. 不删除、不改写任何现有业务数据；可重复执行，单事务；执行前请先备份数据库。

BEGIN;

-- ───────────────────────── 1) 评分汇总预计算表 ─────────────────────────
CREATE TABLE IF NOT EXISTS public.shop_rating_stats (
  shop_id       INT          PRIMARY KEY REFERENCES public.shops(id) ON DELETE CASCADE,
  rating_count  INT          NOT NULL DEFAULT 0,
  average_score NUMERIC(4, 2) NULL,
  distribution  JSONB        NOT NULL DEFAULT '{}'::jsonb,
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.refresh_shop_rating_stats(p_shop_id INT)
RETURNS VOID AS $$
DECLARE
  v_count INT;
  v_avg   NUMERIC(4, 2);
  v_dist  JSONB;
BEGIN
  IF p_shop_id IS NULL THEN
    RETURN;
  END IF;

  SELECT COUNT(*)::int, ROUND(AVG(score)::numeric, 2)
    INTO v_count, v_avg
  FROM public.shop_ratings
  WHERE shop_id = p_shop_id AND status = 'active';

  SELECT COALESCE(jsonb_object_agg(bucket::text, cnt), '{}'::jsonb)
    INTO v_dist
  FROM (
    SELECT GREATEST(1, LEAST(5, ROUND(score::numeric)::int)) AS bucket, COUNT(*)::int AS cnt
    FROM public.shop_ratings
    WHERE shop_id = p_shop_id AND status = 'active'
    GROUP BY 1
  ) t;

  INSERT INTO public.shop_rating_stats (shop_id, rating_count, average_score, distribution, updated_at)
  VALUES (p_shop_id, COALESCE(v_count, 0), v_avg, COALESCE(v_dist, '{}'::jsonb), NOW())
  ON CONFLICT (shop_id) DO UPDATE
    SET rating_count = EXCLUDED.rating_count,
        average_score = EXCLUDED.average_score,
        distribution = EXCLUDED.distribution,
        updated_at = NOW();
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.trg_shop_ratings_refresh_stats()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.refresh_shop_rating_stats(OLD.shop_id);
    RETURN OLD;
  END IF;
  PERFORM public.refresh_shop_rating_stats(NEW.shop_id);
  IF TG_OP = 'UPDATE' AND NEW.shop_id IS DISTINCT FROM OLD.shop_id THEN
    PERFORM public.refresh_shop_rating_stats(OLD.shop_id);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_shop_ratings_stats ON public.shop_ratings;
CREATE TRIGGER trg_shop_ratings_stats
  AFTER INSERT OR UPDATE OR DELETE ON public.shop_ratings
  FOR EACH ROW EXECUTE FUNCTION public.trg_shop_ratings_refresh_stats();

-- 全量回填（幂等）
INSERT INTO public.shop_rating_stats (shop_id, rating_count, average_score, distribution, updated_at)
SELECT s.id,
       COALESCE(COUNT(r.id), 0)::int,
       ROUND(AVG(r.score) FILTER (WHERE r.status = 'active')::numeric, 2),
       COALESCE(
         (SELECT jsonb_object_agg(bucket::text, cnt)
          FROM (
            SELECT GREATEST(1, LEAST(5, ROUND(score::numeric)::int)) AS bucket, COUNT(*)::int AS cnt
            FROM public.shop_ratings r2
            WHERE r2.shop_id = s.id AND r2.status = 'active'
            GROUP BY 1
          ) d),
         '{}'::jsonb
       ),
       NOW()
FROM public.shops s
LEFT JOIN public.shop_ratings r ON r.shop_id = s.id AND r.status = 'active'
GROUP BY s.id
ON CONFLICT (shop_id) DO UPDATE
  SET rating_count = EXCLUDED.rating_count,
      average_score = EXCLUDED.average_score,
      distribution = EXCLUDED.distribution,
      updated_at = NOW();

-- ───────────────────────── 2) 高频查询索引补充（幂等） ─────────────────────────
-- 通知：未读分组统计（按类型）与列表排序
CREATE INDEX IF NOT EXISTS idx_notifications_user_read_type
  ON public.notifications (user_id, is_read, type) WHERE is_read = FALSE;
CREATE INDEX IF NOT EXISTS idx_notifications_user_type_created_at
  ON public.notifications (user_id, type, created_at DESC);

-- 私信：未读统计与按会话取最新消息
CREATE INDEX IF NOT EXISTS idx_messages_unread_sender
  ON public.messages (conversation_id, sender_id, is_read) WHERE is_read = FALSE;

-- 店铺投票 / 评价
CREATE INDEX IF NOT EXISTS idx_shop_votes_shop_date ON public.shop_votes (shop_id, vote_date);
CREATE INDEX IF NOT EXISTS idx_reviews_shop_status ON public.reviews (shop_id, status);

-- 投票举报工单
CREATE INDEX IF NOT EXISTS idx_poll_reports_status_poll
  ON public.poll_reports (status, poll_id) WHERE status IN ('pending', 'accepted');

-- 评价申诉待处理
CREATE INDEX IF NOT EXISTS idx_rating_appeals_status_created
  ON public.rating_appeals (status, created_at DESC);

-- 社区帖子热度排序（点赞数聚合）
CREATE INDEX IF NOT EXISTS idx_post_likes_post ON public.post_likes (post_id);
CREATE INDEX IF NOT EXISTS idx_post_comments_post_created_pub
  ON public.post_comments (post_id, created_at ASC) WHERE status = 'published';

-- ───────────────────────── 3) RLS（Supabase 环境） ─────────────────────────
DO $$
DECLARE
  has_roles BOOLEAN;
BEGIN
  SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') INTO has_roles;
  IF NOT has_roles THEN
    RAISE NOTICE '未检测到 Supabase anon/authenticated 角色，跳过 shop_rating_stats RLS';
    RETURN;
  END IF;

  EXECUTE 'ALTER TABLE public.shop_rating_stats ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.shop_rating_stats FROM anon, authenticated';
  EXECUTE 'GRANT SELECT ON public.shop_rating_stats TO anon, authenticated';
  EXECUTE 'DROP POLICY IF EXISTS shop_rating_stats_select_all ON public.shop_rating_stats';
  EXECUTE 'CREATE POLICY shop_rating_stats_select_all ON public.shop_rating_stats FOR SELECT TO anon, authenticated USING (true)';
END
$$;

COMMIT;
