# 校园美食地图 · 数据库设计（v0.3.0，PostgreSQL）

> 技术栈：PostgreSQL 14+（本地 16 / Supabase 17）+ TypeORM 0.3（NestJS 11）
> 范围：管理员、分类、店铺（含审核字段与 `rejected` 状态）、菜品、榜单（`rankings`）与榜单条目（`ranking_items`）。
> 生产环境 `synchronize` 固定为 `false`，表结构由 `server/sql/schema.sql` 或迁移 SQL 维护。

## 一、实体关系

```text
admins                         # 管理后台账号（不开放注册）
admins 1 ──── N shops          # shops.reviewed_by → admins.id（ON DELETE SET NULL）
categories 1 ──── N shops      # 分类禁用（inactive）后用户端不再返回该分类店铺
shops      1 ──── N dishes     # 菜品随店铺删除级联
rankings   1 ──── N ranking_items N ──── 1 shops   # 榜单条目随榜单或店铺删除级联
```

## 二、表结构

### 1. `admins` 管理员

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `username` | `VARCHAR(50)` | NOT NULL, UNIQUE | 登录账号 |
| `password_hash` | `VARCHAR(255)` | NOT NULL | bcrypt 哈希（cost 10），任何接口不返回 |
| `role` | `VARCHAR(20)` | NOT NULL, DEFAULT `'admin'` | `admin` / `super_admin` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间 |

### 2. `categories` 分类

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `name` | `VARCHAR(50)` | NOT NULL, UNIQUE | 分类名称 |
| `icon` | `VARCHAR(255)` | DEFAULT `''` | 图标名/地址，可选 |
| `sort` | `INT` | NOT NULL, DEFAULT `0` | 升序展示 |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'active'` | `active` / `inactive` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间 |

- 种子分类（8 个）：快餐、面食、小吃、奶茶饮品、烧烤、早餐、夜宵、其他（`sort` 1–8）。
- 删除约束：分类下存在店铺时禁止删除（API 返回 409），需先迁移或删除店铺。

### 3. `shops` 店铺

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `name` | `VARCHAR(100)` | NOT NULL | 店铺名称 |
| `category_id` | `INT` | NOT NULL, FK → `categories.id` (`ON DELETE RESTRICT`) | 分类 ID |
| `location` | `VARCHAR(200)` | NOT NULL, DEFAULT `''` | 位置（食堂/楼层/摊位） |
| `price` | `NUMERIC(8,2)` | NOT NULL, DEFAULT `0`, `CHECK (price >= 0)` | 人均价格（元） |
| `rating` | `NUMERIC(2,1)` | NOT NULL, DEFAULT `0`, `CHECK (rating >= 0 AND rating <= 5)` | 评分 0～5 |
| `business_hours` | `VARCHAR(100)` | NOT NULL, DEFAULT `''` | 营业时间 |
| `tags` | `TEXT[]` | NOT NULL, DEFAULT `'{}'` | 标签（兼容 v0.1 JSON） |
| `description` | `TEXT` | NOT NULL, DEFAULT `''` | 简介 |
| `image_url` | `VARCHAR(500)` | NOT NULL, DEFAULT `''` | 封面图片 URL |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'pending'`, `CHECK (status IN ('pending','published','rejected','offline'))` | 审核 / 上下架状态 |
| `review_note` | `TEXT` | NOT NULL, DEFAULT `''` | 驳回原因（`rejected` 时必填；重新提交或通过后清空） |
| `reviewed_at` | `TIMESTAMPTZ` | NULL | 最近一次审核操作时间（通过 / 驳回 / 下架） |
| `reviewed_by` | `INT` | NULL, FK → `admins.id` (`ON DELETE SET NULL`) | 最近一次审核管理员 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间 |

索引：
- `idx_shops_status_category (status, category_id)` — 公开列表只查 `published` 并按分类筛选
- `idx_shops_category (category_id)` — 后台按分类筛选
- `idx_shops_created_at (created_at DESC)` — 默认列表排序

状态语义与审核流转（v0.3.0）：

| 状态 | 含义 | 公开接口 | 说明 |
|---|---|---|---|
| `pending` | 待审核 | 不返回（详情 404） | 新增店铺默认且固定为 `pending`；已通过 / 已驳回店铺编辑后也会回到 `pending` 并清空审核信息 |
| `published` | 已通过 / 已上架 | 可见 | 仅 `pending` / `rejected` 可审核通过；通过记录 `reviewed_at` 与 `reviewed_by`，清空 `review_note` |
| `rejected` | 已驳回 | 不返回（详情 404） | 驳回时 `review_note` 必填并记录 `reviewed_at` / `reviewed_by`；修改店铺或重新提交后回到 `pending` |
| `offline` | 已下架 | 不返回（详情 404） | 下架后需先「重新提交审核」回到 `pending`，再审核通过；已上架店铺不能直接驳回（需先下架） |

- 历史 `published` 数据在 v0.3 迁移中保持不变。
- 榜单只能添加 `published` 店铺；店铺被驳回 / 下架后不会出现在公开榜单详情中（重新发布或调整后恢复展示）。

### 4. `dishes` 菜品

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `shop_id` | `INT` | NOT NULL, FK → `shops.id` (`ON DELETE CASCADE`) | 所属店铺 |
| `name` | `VARCHAR(100)` | NOT NULL | 菜名 |
| `price` | `NUMERIC(8,2)` | NOT NULL, DEFAULT `0`, `CHECK (price >= 0)` | 价格 |
| `description` | `TEXT` | NOT NULL, DEFAULT `''` | 介绍 |
| `sort` | `INT` | NOT NULL, DEFAULT `0` | 展示顺序（兼容 v0.1 `recommendedDishes` 数组） |

索引：`idx_dishes_shop_id (shop_id)`。

### 5. `rankings` 榜单（v0.3.0 启用）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `title` | `VARCHAR(100)` | NOT NULL | 榜单标题（必填，1–100 字符） |
| `cover_image` | `VARCHAR(500)` | NOT NULL, DEFAULT `''` | 封面图 URL（可选） |
| `description` | `TEXT` | NOT NULL, DEFAULT `''` | 榜单简介（可选） |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'draft'`, `CHECK (status IN ('draft','published','offline'))` | `draft` 草稿 / `published` 已发布 / `offline` 已下线 |
| `sort` | `INT` | NOT NULL, DEFAULT `0` | 排序值，越大越靠前 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间 |

索引：`idx_rankings_status_sort (status, sort DESC, created_at DESC)`。

状态与发布校验：
- `draft`：新建默认状态，公开接口不返回；不添加店铺不可发布。
- `published`：公开接口可见；发布时强制校验：标题非空、至少一个店铺、全部店铺为 `published`，否则 400。
- `offline`：已下线，公开接口不可见；可重新发布（再次执行发布校验）。
- 新建榜单若直接传 `status=published` 会被拒绝（先保存草稿并添加店铺后再发布）。
- 旧版预留字段 `type`、`cover_url`（`cover_image` 的前身）、`published_at` 已由迁移清理/重命名。

### 6. `ranking_items` 榜单条目（v0.3.0 启用）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `ranking_id` | `INT` | NOT NULL, FK → `rankings.id` (`ON DELETE CASCADE`) | 榜单 ID |
| `shop_id` | `INT` | NOT NULL, FK → `shops.id` (`ON DELETE CASCADE`) | 店铺 ID |
| `sort` | `INT` | NOT NULL, DEFAULT `0` | 排序（升序，越小越靠前） |
| `reason` | `TEXT` | NOT NULL, DEFAULT `''` | 推荐理由（可选，≤500 字符） |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间 |

约束与索引：
- `CONSTRAINT uq_ranking_shop UNIQUE (ranking_id, shop_id)`：同一榜单不允许重复添加同一店铺（重复添加接口返回 400）。
- `idx_ranking_items_ranking_sort (ranking_id, sort)`：公开详情按 `sort` 升序展示。
- 删除榜单同步删除其全部条目；删除店铺同步删除该店铺的全部榜单条目（数据库外键 `ON DELETE CASCADE` + 服务层事务清理）。

## 三、建表 SQL

以下为 v0.3.0 全量建表 SQL（等价文件：`server/sql/schema.sql`，可重复执行；末尾含 Supabase RLS 加固块）。

```sql
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS admins (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(50)  NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'admin'
                CHECK (role IN ('admin', 'super_admin')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(50)  NOT NULL UNIQUE,
  icon       VARCHAR(255) NOT NULL DEFAULT '',
  sort       INT          NOT NULL DEFAULT 0,
  status     VARCHAR(20)  NOT NULL DEFAULT 'active'
             CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shops (
  id             SERIAL PRIMARY KEY,
  name           VARCHAR(100)   NOT NULL,
  category_id    INT            NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  location       VARCHAR(200)   NOT NULL DEFAULT '',
  price          NUMERIC(8, 2)  NOT NULL DEFAULT 0 CHECK (price >= 0),
  rating         NUMERIC(2, 1)  NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  business_hours VARCHAR(100)   NOT NULL DEFAULT '',
  tags           TEXT[]         NOT NULL DEFAULT '{}',
  description    TEXT           NOT NULL DEFAULT '',
  image_url      VARCHAR(500)   NOT NULL DEFAULT '',
  status         VARCHAR(20)    NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'published', 'rejected', 'offline')),
  review_note    TEXT           NOT NULL DEFAULT '',
  reviewed_at    TIMESTAMPTZ    NULL,
  reviewed_by    INT            NULL REFERENCES admins(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shops_status_category ON shops (status, category_id);
CREATE INDEX IF NOT EXISTS idx_shops_category ON shops (category_id);
CREATE INDEX IF NOT EXISTS idx_shops_created_at ON shops (created_at DESC);

CREATE TABLE IF NOT EXISTS dishes (
  id          SERIAL PRIMARY KEY,
  shop_id     INT           NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name        VARCHAR(100)  NOT NULL,
  price       NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  description TEXT          NOT NULL DEFAULT '',
  sort        INT           NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_dishes_shop_id ON dishes (shop_id);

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
CREATE INDEX IF NOT EXISTS idx_rankings_status_sort ON rankings (status, sort DESC, created_at DESC);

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
CREATE INDEX IF NOT EXISTS idx_ranking_items_ranking_sort ON ranking_items (ranking_id, sort);

DROP TRIGGER IF EXISTS trg_admins_updated_at ON admins;
CREATE TRIGGER trg_admins_updated_at BEFORE UPDATE ON admins
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_categories_updated_at ON categories;
CREATE TRIGGER trg_categories_updated_at BEFORE UPDATE ON categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_shops_updated_at ON shops;
CREATE TRIGGER trg_shops_updated_at BEFORE UPDATE ON shops
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_rankings_updated_at ON rankings;
CREATE TRIGGER trg_rankings_updated_at BEFORE UPDATE ON rankings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_ranking_items_updated_at ON ranking_items;
CREATE TRIGGER trg_ranking_items_updated_at BEFORE UPDATE ON ranking_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
```

### 从 v0.2 升级到 v0.3 的正式迁移 SQL

> 文件：`server/sql/migrations/20261228_v0_3_0_shop_review_and_rankings.sql`（可重复执行，单事务）

迁移内容：

1. `shops` 新增 `review_note TEXT NOT NULL DEFAULT ''`、`reviewed_at TIMESTAMPTZ NULL`、`reviewed_by INT NULL`（条件添加外键 `fk_shops_reviewed_by → admins(id) ON DELETE SET NULL`）。
2. `shops.status` 默认值改为 `'pending'`；重建 CHECK 约束为 `('pending','published','rejected','offline')`（保留历史 `published` 数据不变）。
3. `rankings` 兼容旧 v0.2 预留表：`cover_url → cover_image` 重命名（若旧列存在且新列不存在）、补齐 `cover_image` 与 `sort`、删除旧列 `type` / `published_at`、重建 `rankings_status_check`、重建索引 `idx_rankings_status_sort (status, sort DESC, created_at DESC)`。
4. `ranking_items` 补齐 `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`、确保 `uq_ranking_shop (ranking_id, shop_id)` 唯一约束与 `idx_ranking_items_ranking_sort` 索引。
5. 重建 `trg_shops_updated_at`、`trg_rankings_updated_at`、`trg_ranking_items_updated_at` 触发器。
6. 不修改历史 `published` 店铺数据；不写入任何管理员账号或密码。

执行方式（任选其一）：

- Supabase：Dashboard → SQL Editor → 新建查询 → 粘贴迁移文件全文执行（本地已连续执行两次验证幂等）。
- 本地 / 任意 PostgreSQL：`psql "$DATABASE_URL" -f server/sql/migrations/20261228_v0_3_0_shop_review_and_rankings.sql`。
- 全新环境可直接执行 `server/sql/schema.sql`（已是 v0.3 最新结构），再按需执行 `server/sql/seed-demo.sql`。

> 兜底方式：在本地配置 `DATABASE_URL` 后执行 `cd server && npm run migration:run`（初始迁移已同步 v0.3 结构）。`synchronize` 始终为 `false`，生产不依赖 ORM 自动建表。

## 四、初始化数据

- **管理员（不写入公开 SQL）**：
  - 后端启动时（`AdminBootstrapService`）检查 `admins` 表：**已有管理员则跳过；没有时**使用环境变量 `ADMIN_USERNAME`（默认 `admin`）与 `ADMIN_PASSWORD` 创建 `super_admin`，密码以 bcrypt（cost 10）哈希入库。
  - `ADMIN_PASSWORD` 需为 8–64 位且同时包含字母与数字；未配置或强度不足时仅记录日志并跳过，不会写入明文密码。
  - 本地 `npm run seed` 同样不写死默认密码：管理员不存在时必须提供合法的 `ADMIN_PASSWORD`（8–64 位且含字母与数字），否则脚本报错退出；不开放注册接口。首次创建后请登录并在「修改密码」页更换。
- **分类**：8 个种子分类，`status='active'`；由 `npm run seed` 写入，线上也可在管理后台创建。
- **示例店铺**：`server/data/sample-shops.json`（与仓库根 `data/sample-shops.json` 相同）的 10 家店铺导入 `shops` / `dishes`，其中 8 家 `published`、1 家 `pending`、1 家 `offline`；线上可不导入，直接在管理后台新增。
- **榜单**：不写入种子数据；由管理后台「榜单管理」创建，发布前需添加至少一个已通过审核的店铺。
- Seed 执行：`cd server && npm run seed`（幂等：已存在则跳过，不覆盖后台修改）。

## 五、JSON ↔ 数据表映射（v0.1 兼容）

| v0.1 JSON 字段 | v0.3 表字段 | 说明 |
|---|---|---|
| `name` / `location` / `price` / `rating` / `businessHours` / `description` / `imageUrl` / `tags` | `shops.*` | snake_case 映射 |
| `category`（中文名） | `categories.id` | 按名称匹配；不存在时自动创建（`active`，`sort=99`） |
| `recommendedDishes[]` | `dishes` | 按数组顺序写 `sort`，`price=0`、`description=''` |
| `status` | `shops.status` | 原值 `pending` / `published` / `rejected` / `offline`，缺省 `pending` |
| `reviewNote` / `reviewedAt` / `reviewedBy`（v0.3 导出） | `shops.review_note` / `reviewed_at` / `reviewed_by` | 仅管理端导出包含；导入时不信任 `id` |
| `id` | —（忽略） | 使用数据库自增主键；导出时使用数据库 ID |

## 六、只读过滤与安全规则

- **公开接口**在 Service 层强制：
  - `/api/shops`、`/api/shops/:id`：`shops.status = 'published'` 且所属分类 `status = 'active'`；其他状态一律不返回（详情 404）。
  - `/api/rankings`、`/api/rankings/:id`：`rankings.status = 'published'`；详情仅返回 `published` 且分类 `active` 的店铺条目，按 `ranking_items.sort ASC, id ASC` 排序，未发布 / 不存在返回 404；列表的 `itemCount` 只统计公开可见条目。
  - 不信任任何前端传入的 `status` 参数。
- **管理接口**（`/api/admin/**`、`/api/upload`、`/api/auth/profile`、`/api/auth/change-password`）：全局 `JwtAuthGuard` + `RolesGuard`，无有效 Bearer Token 返回 401；角色不足以 403。店铺审核（approve / reject / offline / resubmit）与榜单管理接口全部需要 JWT。
- **不返回敏感字段**：所有查询排除 `password_hash`；管理员对象统一序列化为 `{ id, username, role, createdAt, updatedAt }`；错误响应不返回堆栈、`JWT_SECRET`、数据库连接信息。
- **统一响应**：`{ code, message, data }`；成功 `code=0`，失败 `code` 为 HTTP 状态码（400 参数错误 / 401 未登录 / 403 权限不足 / 404 资源不存在 / 409 重复数据 / 500 服务器错误）。
- **上传约束**：`image_url` / `cover_image` 仅存上传接口返回的 URL；文件落盘在 `server/uploads/`，经 `/uploads/` 静态访问。
- **备份**：本地部署用 `pg_dump` 每日备份 + `server/uploads/` 归档；Supabase 免费版不提供可靠自动备份，需定期在管理后台「数据」页导出 JSON，并可用 `pg_dump` 手动备份；`/api/admin/data/import` 恢复（按 `id` 更新、无 `id` 新增，重复 `name` 覆盖开关）。
- **云端连接（Supabase）**：优先使用 `DATABASE_URL`（Session Pooler / Direct，`?sslmode=require`）；远程地址默认开启 SSL（`rejectUnauthorized: false`），可通过 `DB_SSL=false/true` 显式覆盖。完整步骤见 `docs/deploy-free.md`。
