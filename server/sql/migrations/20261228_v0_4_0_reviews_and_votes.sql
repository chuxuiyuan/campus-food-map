-- 校园食集（Campus Eats） v0.4.0 · 正式数据库迁移 SQL
-- 适用：v0.3.0 已初始化的 PostgreSQL 14+ / Supabase 数据库（可重复执行）
-- 内容：
--   1. 新增 reviews 店铺评价表（公开评价默认展示，管理员可隐藏 / 恢复 / 回复 / 删除）。
--   2. 新增 votes 店铺人气投票表（同一设备对同一店铺每天 1 票，唯一约束兜底）。
--   3. 删除店铺时评价与投票随外键 ON DELETE CASCADE 一并删除。
--   4. 补齐 updated_at 触发器与 Supabase 安全加固（关闭 anon / authenticated 直接访问）。
-- 用法：Supabase Dashboard -> SQL Editor -> 粘贴执行；本地：psql "$DATABASE_URL" -f 本文件。
-- 注意：生产环境应用 synchronize 固定为 false，表结构仅通过本 SQL（或 TypeORM 迁移）维护。

BEGIN;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────────────────────
-- 1. reviews 店铺评价
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reviews (
  id         SERIAL PRIMARY KEY,
  shop_id    INT          NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  device_id  VARCHAR(64)  NOT NULL,
  nickname   VARCHAR(20)  NOT NULL DEFAULT '匿名同学',
  rating     INT          NOT NULL CHECK (rating >= 1 AND rating <= 5),
  content    TEXT         NOT NULL,
  status     VARCHAR(20)  NOT NULL DEFAULT 'published'
             CHECK (status IN ('published', 'hidden')),
  reply      TEXT         NOT NULL DEFAULT '',
  replied_at TIMESTAMPTZ  NULL,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reviews_shop_status_created ON reviews (shop_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_status_created ON reviews (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_device_shop ON reviews (device_id, shop_id);

-- ─────────────────────────────────────────────────────────────
-- 2. votes 店铺人气投票（每设备每店每日 1 票）
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS votes (
  id         SERIAL PRIMARY KEY,
  shop_id    INT         NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  device_id  VARCHAR(64) NOT NULL,
  vote_date  DATE        NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_vote_shop_device_date UNIQUE (shop_id, device_id, vote_date)
);
CREATE INDEX IF NOT EXISTS idx_votes_shop_date ON votes (shop_id, vote_date);
CREATE INDEX IF NOT EXISTS idx_votes_date ON votes (vote_date);

-- ─────────────────────────────────────────────────────────────
-- 3. updated_at 触发器（先删后建，可重复执行）
-- ─────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_reviews_updated_at ON reviews;
CREATE TRIGGER trg_reviews_updated_at BEFORE UPDATE ON reviews
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- 4. Supabase 安全加固：关闭 PostgREST 直接访问业务表
-- ─────────────────────────────────────────────────────────────
DO $$
DECLARE
  tbl text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    FOREACH tbl IN ARRAY ARRAY['reviews', 'votes']
    LOOP
      EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
      EXECUTE format('REVOKE ALL ON TABLE %I FROM anon, authenticated', tbl);
    END LOOP;
  END IF;
END
$$;

COMMIT;
