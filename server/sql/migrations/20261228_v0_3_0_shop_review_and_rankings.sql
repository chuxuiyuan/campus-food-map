-- 校园食集（Campus Eats） v0.3.0 · 正式数据库迁移 SQL
-- 适用：v0.2.0-test 已初始化的 PostgreSQL 14+ / Supabase 数据库（可重复执行）
-- 内容：
--   1. shops 增加审核字段 review_note / reviewed_at / reviewed_by，状态增加 rejected，默认 pending；
--      历史数据不做 UPDATE，已有 published 店铺保持 published。
--   2. rankings 字段调整为 title / cover_image / description / status / sort / created_at / updated_at。
--   3. ranking_items 增加 updated_at，保留唯一约束 (ranking_id, shop_id) 与级联删除。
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
-- 1. shops 店铺审核字段与 rejected 状态
-- ─────────────────────────────────────────────────────────────
ALTER TABLE shops ADD COLUMN IF NOT EXISTS review_note TEXT NOT NULL DEFAULT '';
ALTER TABLE shops ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ NULL;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS reviewed_by INT NULL;

-- 历史 published 数据保持 published；新增记录仍默认 pending（列默认值不变）
ALTER TABLE shops ALTER COLUMN status SET DEFAULT 'pending';

ALTER TABLE shops DROP CONSTRAINT IF EXISTS shops_status_check;
ALTER TABLE shops
  ADD CONSTRAINT shops_status_check
  CHECK (status IN ('pending', 'published', 'rejected', 'offline'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_shops_reviewed_by' AND conrelid = 'shops'::regclass
  ) THEN
    ALTER TABLE shops
      ADD CONSTRAINT fk_shops_reviewed_by
      FOREIGN KEY (reviewed_by) REFERENCES admins(id) ON DELETE SET NULL;
  END IF;
END
$$;

-- ─────────────────────────────────────────────────────────────
-- 2. rankings 榜单字段调整（兼容 v0.2 预留表）
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS rankings (
  id          SERIAL PRIMARY KEY,
  title       VARCHAR(100) NOT NULL,
  cover_image VARCHAR(500) NOT NULL DEFAULT '',
  description TEXT         NOT NULL DEFAULT '',
  status      VARCHAR(20)  NOT NULL DEFAULT 'draft'
              CHECK (status IN ('draft', 'published', 'offline')),
  sort        INT          NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  -- v0.2 预留表字段名为 cover_url，迁移时保留已有数据
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'rankings' AND column_name = 'cover_url'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'rankings' AND column_name = 'cover_image'
  ) THEN
    ALTER TABLE rankings RENAME COLUMN cover_url TO cover_image;
  END IF;
END
$$;

ALTER TABLE rankings ADD COLUMN IF NOT EXISTS cover_image VARCHAR(500) NOT NULL DEFAULT '';
ALTER TABLE rankings ADD COLUMN IF NOT EXISTS sort INT NOT NULL DEFAULT 0;
ALTER TABLE rankings DROP COLUMN IF EXISTS type;
ALTER TABLE rankings DROP COLUMN IF EXISTS published_at;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'rankings_status_check' AND conrelid = 'rankings'::regclass
  ) THEN
    ALTER TABLE rankings
      ADD CONSTRAINT rankings_status_check
      CHECK (status IN ('draft', 'published', 'offline'));
  END IF;
END
$$;

DROP INDEX IF EXISTS idx_rankings_status_published;
CREATE INDEX IF NOT EXISTS idx_rankings_status_sort ON rankings (status, sort DESC, created_at DESC);

-- ─────────────────────────────────────────────────────────────
-- 3. ranking_items 榜单条目
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ranking_items (
  id         SERIAL PRIMARY KEY,
  ranking_id INT  NOT NULL REFERENCES rankings(id) ON DELETE CASCADE,
  shop_id    INT  NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  sort       INT  NOT NULL DEFAULT 0,
  reason     TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ranking_shop UNIQUE (ranking_id, shop_id)
);

ALTER TABLE ranking_items ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_ranking_shop' AND conrelid = 'ranking_items'::regclass
  ) THEN
    ALTER TABLE ranking_items ADD CONSTRAINT uq_ranking_shop UNIQUE (ranking_id, shop_id);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_ranking_items_ranking_sort ON ranking_items (ranking_id, sort);

-- ─────────────────────────────────────────────────────────────
-- 4. updated_at 触发器（先删后建，可重复执行）
-- ─────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_shops_updated_at ON shops;
CREATE TRIGGER trg_shops_updated_at BEFORE UPDATE ON shops
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_rankings_updated_at ON rankings;
CREATE TRIGGER trg_rankings_updated_at BEFORE UPDATE ON rankings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_ranking_items_updated_at ON ranking_items;
CREATE TRIGGER trg_ranking_items_updated_at BEFORE UPDATE ON ranking_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
