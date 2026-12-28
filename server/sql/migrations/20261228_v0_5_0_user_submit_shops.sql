-- 校园食集（Campus Eats） v0.5.0 · 正式数据库迁移 SQL
-- 适用：v0.4.0 已初始化的 PostgreSQL 14+ / Supabase 数据库（可重复执行）
-- 内容：
--   1. shops 表新增 source（admin 管理员新增 / user 用户端提交，默认 admin）。
--   2. shops 表新增 submitter_device_id（用户提交时的匿名设备标识，仅管理端脱敏展示，不通过公开接口泄露）。
--   3. 为来源筛选、待审核用户提交优先排序、我的提交记录查询补充索引。
--   4. 既有店铺自动归为 admin，不修改任何既有数据；删除、下架、编辑重审等既有约束保持不变。
-- 用法：Supabase Dashboard -> SQL Editor -> 粘贴执行；本地：psql "$DATABASE_URL" -f 本文件。
-- 注意：生产环境应用 synchronize 固定为 false，表结构仅通过本 SQL（或 TypeORM 迁移）维护。

BEGIN;

ALTER TABLE shops ADD COLUMN IF NOT EXISTS source VARCHAR(20) NOT NULL DEFAULT 'admin';
ALTER TABLE shops ADD COLUMN IF NOT EXISTS submitter_device_id VARCHAR(64) NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_shops_source'
  ) THEN
    ALTER TABLE shops
      ADD CONSTRAINT chk_shops_source CHECK (source IN ('admin', 'user'));
  END IF;
END
$$;

-- 管理端来源筛选 + 待审核时用户提交优先排序
CREATE INDEX IF NOT EXISTS idx_shops_source_status_created
  ON shops (source, status, created_at DESC);
-- 用户端「我的提交记录」按设备查询
CREATE INDEX IF NOT EXISTS idx_shops_submitter_created
  ON shops (submitter_device_id, created_at DESC);
-- 待审核列表：status = pending 时 source = user 优先
CREATE INDEX IF NOT EXISTS idx_shops_pending_priority
  ON shops (status, source, created_at DESC);

COMMIT;
