# 校园美食地图 · 数据库设计（v0.2.0-test，PostgreSQL）

> 依据：《校园美食地图 v0.2 开发文档》
> 技术栈：PostgreSQL 16 + TypeORM 0.3（NestJS 11）
> 范围：管理员、分类、店铺、菜品；`rankings` / `ranking_items` 仅建表预留，v0.2 不开发页面与业务接口。

## 一、实体关系

```text
admins                         # 管理后台账号（不开放注册）
categories 1 ──── N shops      # 分类禁用（inactive）后用户端不再返回该分类店铺
shops      1 ──── N dishes     # 菜品随店铺删除级联
rankings   1 ──── N ranking_items N ──── 1 shops   # v0.3 启用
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
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'pending'` | `pending` 待审核 / `published` 已上架 / `offline` 已下架 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间 |

索引：
- `idx_shops_status_category (status, category_id)` — 公开列表只查 `published` 并按分类筛选
- `idx_shops_category (category_id)` — 后台按分类筛选
- `idx_shops_created_at (created_at DESC)` — 默认列表排序

状态语义：
- `pending`：管理后台新建默认状态，**公开接口不返回**
- `published`：已上架，公开接口可见
- `offline`：已下架，公开接口不可见；管理后台仍可查询与重新上架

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

### 5. `rankings` 榜单（v0.3 预留，仅建表）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `title` | `VARCHAR(100)` | NOT NULL | 榜单名称，如「本周美食榜」 |
| `type` | `VARCHAR(50)` | NOT NULL, DEFAULT `''` | 类型，如 `weekly` / `late_night` |
| `cover_url` | `VARCHAR(500)` | NOT NULL, DEFAULT `''` | 封面 |
| `description` | `TEXT` | NOT NULL, DEFAULT `''` | 说明 |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'draft'` | `draft` / `published` / `offline` |
| `published_at` | `TIMESTAMPTZ` | NULL | 发布时间 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间 |

索引：`idx_rankings_status_published (status, published_at DESC)`。

### 6. `ranking_items` 榜单条目（v0.3 预留，仅建表）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `ranking_id` | `INT` | NOT NULL, FK → `rankings.id` (`ON DELETE CASCADE`) | 榜单 ID |
| `shop_id` | `INT` | NOT NULL, FK → `shops.id` (`ON DELETE CASCADE`) | 店铺 ID |
| `sort` | `INT` | NOT NULL, DEFAULT `0` | 排序（升序） |
| `reason` | `TEXT` | NOT NULL, DEFAULT `''` | 推荐理由 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |

约束：`UNIQUE (ranking_id, shop_id)`；索引 `idx_ranking_items_ranking_sort (ranking_id, sort)`。

## 三、建表 SQL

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
                 CHECK (status IN ('pending', 'published', 'offline')),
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
  id           SERIAL PRIMARY KEY,
  title        VARCHAR(100) NOT NULL,
  type         VARCHAR(50)  NOT NULL DEFAULT '',
  cover_url    VARCHAR(500) NOT NULL DEFAULT '',
  description  TEXT         NOT NULL DEFAULT '',
  status       VARCHAR(20)  NOT NULL DEFAULT 'draft'
               CHECK (status IN ('draft', 'published', 'offline')),
  published_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rankings_status_published ON rankings (status, published_at DESC);

CREATE TABLE IF NOT EXISTS ranking_items (
  id         SERIAL PRIMARY KEY,
  ranking_id INT  NOT NULL REFERENCES rankings(id) ON DELETE CASCADE,
  shop_id    INT  NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  sort       INT  NOT NULL DEFAULT 0,
  reason     TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ranking_shop UNIQUE (ranking_id, shop_id)
);
CREATE INDEX IF NOT EXISTS idx_ranking_items_ranking_sort ON ranking_items (ranking_id, sort);

-- 触发器先删后建，便于在 Supabase SQL Editor 重复执行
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
```

> 迁移文件位于 `server/src/database/migrations/1798380000000-InitSchema.ts`，SQL 与上表逐项一致；`npm run migration:run` 执行。`synchronize` 始终为 `false`。
> 云端部署（Supabase）可二选一：① 在 Supabase SQL Editor 执行上面整段 SQL（等价文件：`server/sql/schema.sql`，可在其后执行 `server/sql/seed-demo.sql` 写入测试分类与示例店铺，均不含管理员）；② 本地配置 `DATABASE_URL` 后执行 `cd server && npm run migration:run`。两种方式均不写入管理员账号，管理员由后端首次启动时按环境变量创建。

## 四、初始化数据

- **管理员（不写入公开 SQL）**：
  - 后端启动时（`AdminBootstrapService`）检查 `admins` 表：**已有管理员则跳过；没有时**使用环境变量 `ADMIN_USERNAME`（默认 `admin`）与 `ADMIN_PASSWORD` 创建 `super_admin`，密码以 bcrypt（cost 10）哈希入库。
  - `ADMIN_PASSWORD` 需为 8–64 位且同时包含字母与数字；未配置或强度不足时仅记录日志并跳过，不会写入明文密码。
  - 本地 `npm run seed` 同样不写死默认密码：管理员不存在时必须提供合法的 `ADMIN_PASSWORD`（8–64 位且含字母与数字），否则脚本报错退出；不开放注册接口。首次创建后请登录并在「修改密码」页更换。
- **分类**：8 个种子分类，`status='active'`；由 `npm run seed` 写入，线上也可在管理后台创建。
- **示例店铺**：`server/data/sample-shops.json`（与仓库根 `data/sample-shops.json` 相同）的 10 家店铺导入 `shops` / `dishes`，其中 8 家 `published`、1 家 `pending`、1 家 `offline`；线上可不导入，直接在管理后台新增。
- Seed 执行：`cd server && npm run seed`（幂等：已存在则跳过，不覆盖后台修改）。

## 五、JSON ↔ 数据表映射（v0.1 兼容）

| v0.1 JSON 字段 | v0.2 表字段 | 说明 |
|---|---|---|
| `name` / `location` / `price` / `rating` / `businessHours` / `description` / `imageUrl` / `tags` | `shops.*` | snake_case 映射 |
| `category`（中文名） | `categories.id` | 按名称匹配；不存在时自动创建（`active`，`sort=99`） |
| `recommendedDishes[]` | `dishes` | 按数组顺序写 `sort`，`price=0`、`description=''` |
| `status` | `shops.status` | 原值 `pending` / `published` / `offline`，缺省 `pending` |
| `id` | —（忽略） | v0.2 使用自增主键；导出时使用数据库 ID |

## 六、只读过滤与安全规则

- **公开接口**（`/api/shops`、`/api/shops/:id`、`/api/categories`）在 Service 层强制：
  - `shops.status = 'published'`
  - `categories.status = 'active'`（且店铺所属分类为 `active`）
  - 不信任任何前端传入的 `status` 参数
- **管理接口**（`/api/admin/**`、`/api/upload`、`/api/auth/profile`、`/api/auth/change-password`）：全局 `JwtAuthGuard` + `RolesGuard`，无有效 Bearer Token 返回 401；角色不足以 403。
- **不返回敏感字段**：所有查询排除 `password_hash`；管理员对象统一序列化为 `{ id, username, role, createdAt, updatedAt }`。
- **上传约束**：`image_url` 仅存上传接口返回的 URL；文件落盘在 `server/uploads/`，经 `/uploads/` 静态访问。
- **备份**：本地部署用 `pg_dump` 每日备份 + `server/uploads/` 归档；Supabase 免费版不提供可靠自动备份，需定期在管理后台「数据」页导出 JSON，并可用 `pg_dump` 手动备份；`/api/admin/data/import` 恢复（按 `id` 更新、无 `id` 新增，重复 `name` 覆盖开关）。
- **云端连接（Supabase）**：优先使用 `DATABASE_URL`（Session Pooler / Direct，`?sslmode=require`）；远程地址默认开启 SSL（`rejectUnauthorized: false`），可通过 `DB_SSL=false/true` 显式覆盖。完整步骤见 `docs/deploy-free.md`。
