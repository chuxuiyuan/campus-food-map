# 校园食集（Campus Eats） · 免费云部署手册（deploy-free）

> **v0.3.0 部署说明（2026-12-28 更新）**：本版本新增**店铺后台审核**（`pending / published / rejected / offline`）与**榜单管理系统**（`draft / published / offline`）。从 v0.2 升级必须先在 Supabase 执行正式迁移 SQL `server/sql/migrations/20261228_v0_3_0_shop_review_and_rankings.sql`（或执行新版 `server/sql/schema.sql`），再重新部署 Railway 后端、管理后台与 H5；上线后依次验证审核接口、榜单接口与管理后台 / H5 页面，全部通过后再云打包 APK。完整步骤见本文末「[十一、v0.3.0 升级部署](#十一v030-升级部署从-v02-到-v03)」。v0.3.0 线上测试结果见 [`docs/deploy-status-v0.3.0.md`](./deploy-status-v0.3.0.md)。

> **v0.2.0-test 线上部署说明（2026-12-28 更新）**：v0.2.0-test 已上线并通过 20 项线上测试。由于 Render 创建 Web Service 强制要求绑定信用卡（`402 Payment information is required`），后端已改用**无需绑卡的 Railway 免费实例**（新加坡 `asia-southeast1`），其余仍为 Supabase + Cloudflare Pages。实际线上地址：管理后台 <https://campus-food-map-admin.pages.dev>、H5 <https://campus-food-map-h5.pages.dev>、后端 <https://campus-food-map-api-production.up.railway.app>。Railway 部署、环境变量与测试结果见 [`docs/deploy-status-v0.2.0-test.md`](deploy-status-v0.2.0-test.md)；本手册保留为 Render 方案参考（`render.yaml` 仍可作为备用蓝图）。

> 版本：v0.3.0（versionCode 300）
> 项目：校园食集（Campus Eats）
> 适用方案：GitHub 保存代码 · Supabase PostgreSQL · Render 免费 Web Service · Cloudflare Pages（H5 / 管理后台独立站点）· HBuilderX 云打包 APK
> 接口协议：线上统一使用 **HTTPS**

| 模块 | 部署目标 | 目录 | 线上地址示例 |
|---|---|---|---|
| H5 用户端 | Cloudflare Pages（独立站点） | `app/` | `https://campus-food-map-h5.pages.dev` |
| 管理后台 | Cloudflare Pages（独立站点） | `admin/` | `https://campus-food-map-admin.pages.dev` |
| 后端 API | Render Web Service（Free） | `server/` | `https://campus-food-map-api.onrender.com` |
| PostgreSQL | Supabase（Free） | — | 托管连接串 `DATABASE_URL` |
| 图片 | 测试阶段外链，后续 Supabase Storage | — | `https://...` 外链图片 |

## 0. 代码侧已完成项（先检查再部署）

以下文件已按本方案修改并验证，平台控制台步骤从第二节开始：

| 文件 | 变更 | 作用 |
|---|---|---|
| `server/src/database/data-source.ts` | 优先读取 `DATABASE_URL`，远程数据库默认开启 SSL，连接池上限 5 | 连接 Supabase PostgreSQL |
| `server/src/main.ts` | 根路径 `GET /health` 返回 `{ status: "ok", ... }`；Swagger 仅挂载 `/api/docs`（旧 `/docs` 302 跳转），由 `SWAGGER_ENABLED` 控制且生产默认关闭；`CORS_ORIGIN` 优先并兼容旧 `CORS_ORIGINS`；生产环境仅允许白名单域名、忽略 `*`、禁止放行 `localhost`；生产环境校验 `JWT_SECRET` 强度；开启 `trust proxy` | 健康检查、CORS、安全基线 |
| `server/src/app.controller.ts` | 抽出 `buildHealthPayload()`，保留 `GET /api/health` | 根路径返回 `{ status: "ok", ... }`，`/api/health` 保持统一结构 |
| `server/src/auth/admin-bootstrap.service.ts`、`auth.module.ts` | 首次启动检查 `admins` 表，无管理员时用 `ADMIN_USERNAME` / `ADMIN_PASSWORD` 创建 `super_admin`，bcrypt（cost 10）入库 | 默认管理员不写入公开 SQL |
| `server/src/upload/upload.controller.ts` | `PUBLIC_BASE_URL` 优先，其次 Render 的 `RENDER_EXTERNAL_URL` | 避免上传接口返回 `localhost` 图片地址 |
| `server/src/database/seeds/seed.ts`、`server/data/sample-shops.json` | 示例数据内置到 `server/data/`，seed 自动查找 | Render 只部署 `server/` 时 seed 仍可用 |
| `server/.env.example` | 补充 `DATABASE_URL`、`DB_SSL`、`CORS_ORIGIN` 与 Render 生产示例 | 环境变量示例 |
| `admin/public/_redirects` | `/*    /index.html   200` | Cloudflare Pages 刷新回退，避免 404 |
| `admin/.env.example` | 说明本地留空走代理、线上配置 `VITE_API_BASE_URL` | 管理后台环境变量 |
| `admin/src/views/Shops.vue` | 店铺表单支持粘贴外链图片 URL，也保留本地上传 | 测试阶段使用外链图片 |
| `app/public/_redirects`、`app/vite.config.js` | 构建结束自动复制 `_redirects` 到 H5 产物；生产构建强制 `VITE_API_BASE_URL` 为 HTTPS 且禁止 `localhost` / `127.0.0.1` | H5 回退、防止调试地址进正式包 |
| `app/.env.production`、`app/.env.example`、`app/.env.development.example` | 正式环境占位为 HTTPS；开发模板单独存放，本地 `.env.development` 不入库 | 环境变量配置 |
| `.gitignore` | 忽略 `node_modules/`、`dist/`、`.env`、`.env.local`、`app/.env.development`、`uploads/` 等 | 防止密码与构建产物入库 |
| `docs/database.md` | 建表 SQL 的触发器可重复执行；补充管理员启动创建与 Supabase 说明 | 初始化 Supabase |
| `docs/deploy-free.md` | 本手册 | 部署步骤与检查清单 |

> 验证情况：后端编译、82 项接口断言、`/health`、`/api/health`、`/api/docs`、生产模式 Swagger 开关与 CORS 白名单、首次启动创建管理员（bcrypt 哈希）、`DATABASE_URL` 迁移与 seed 均已本地验证；管理后台与 H5 构建产物均包含 `_redirects`，H5 生产产物内联 HTTPS 地址且无本地调试地址。

---

## 一、创建 GitHub 仓库

建议目录（与当前仓库一致）：

```text
campus-food-map/
├─ app/                 # UniApp 用户端（H5 + Android）
├─ admin/               # Vue 3 + Element Plus 管理后台
├─ server/              # NestJS API
├─ data/                # 示例数据（根目录）
├─ docs/                # 文档与预览图
├─ docker-compose.yml   # 本地 PostgreSQL
├─ .gitignore
└─ README.md
```

**不要提交的内容**：`.env`、`node_modules/`、`dist/`、`uploads/`、数据库密码、JWT 密钥、本地调试地址。

仓库根目录 `.gitignore` 已配置为：

```gitignore
node_modules/

# 构建产物（server / admin / app 均不提交）
dist/
app/unpackage/

# 环境变量与本地调试地址（.env.example / .env.production 仅保留模板）
.env
.env.local
.env.*.local
app/.env.development

# 上传文件与日志
uploads/
*.log

# 系统与编辑器
.DS_Store
.hbuilderx/
```

上传代码：

```bash
cd campus-food-map

# 首次提交前确认没有敏感文件被跟踪（应无输出）
git status --short
# 不应出现 server/.env、admin/.env、node_modules/、dist/、server/uploads/

git init
git add -A
git status --short
git commit -m "feat: campus food map v0.2"
git branch -M main
git remote add origin https://github.com/<你的用户名>/campus-food-map.git
git push -u origin main
```

提交后复查：

```bash
git ls-files | grep -E '(^|/)\.env$|node_modules/|(^|/)dist/|uploads/' || echo "OK：未跟踪敏感文件"
```

> 说明：
> - `server/.env` 仅用于本地开发，已被忽略；Render 上使用控制台环境变量。
> - `app/.env.production` 只保存**公开的 HTTPS 接口地址占位**（不含密钥）；Cloudflare / 云打包前替换为真实 Render 地址。
> - `app/.env.development.example` 是局域网开发模板，真实 `.env.development` 已被忽略，不会上传 GitHub。

---

## 二、创建 Supabase 数据库

1. 注册并登录 Supabase，新建项目（Free 计划），选择离用户较近的区域，**保存数据库密码**（只显示一次，忘记需重置）。
2. 在项目 **Connect / Project Settings → Database → Connection string** 复制连接地址。Render 上推荐选择 **Session pooler（会话池，端口 5432）**，兼容 IPv4 与迁移：

```text
postgresql://postgres.<project-ref>:<URL编码后的密码>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
```

- 密码中若含 `@`、`#`、`/`、`:`、`?` 等特殊字符，必须先做 URL 编码（可使用在线 URL 编码或 Node 的 `encodeURIComponent`）。
- Direct connection（`db.<ref>.supabase.co:5432`）也可用，但部分网络仅解析 IPv6；Render 连不上时改用 Session pooler。
- Transaction pooler（端口 6543）不建议用于 `migration:run` 等迁移命令。
- 后端 `data-source.ts` 对非本地地址默认启用 SSL（`rejectUnauthorized: false`），也可显式在 Render 配置 `DB_SSL=true`。
- 连接串即 `DATABASE_URL`，后续配置到 Render 环境变量，**不要提交到 GitHub**。

### 建表（二选一）

**方式 A（推荐，免本地环境）：Supabase SQL Editor**

1. 进入 Supabase 控制台 → **SQL Editor → New query**。
2. 直接复制仓库内 `server/sql/schema.sql` 全文（与 `docs/database.md` 第三节一致，包含 `set_updated_at()` 函数、6 张表、索引与触发器，可重复执行）并点击 **Run**。
3. 需要测试分类与示例店铺时，再复制 `server/sql/seed-demo.sql` 执行（8 个分类、10 家店铺：8 published / 1 pending / 1 offline，可重复执行）。
4. 在 Table Editor 中确认出现 `admins`、`categories`、`shops`、`dishes`、`rankings`、`ranking_items` 六张表。
5. **不要**在 SQL 中写入管理员账号或密码哈希：`schema.sql` 与 `seed-demo.sql` 均不包含管理员；后端首次启动时会检查 `admins` 表，无管理员时按环境变量安全创建。

**方式 B（本地执行迁移）：**

```bash
cd server
# 将 DATABASE_URL 临时写入本地 server/.env，或直接在命令前传入（Bash）
DATABASE_URL="postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require" \
  npm run migration:run
```

- 迁移文件：`server/src/database/migrations/1798380000000-InitSchema.ts`；与 `docs/database.md` 的 SQL 逐项一致。
- 两种方式可以共存：即使先执行了 SQL，再执行 `migration:run` 也会因 `IF NOT EXISTS` / `DROP TRIGGER IF EXISTS` 安全通过并记录迁移记录。

### 管理员创建规则

- 不在公开 SQL 中插入默认管理员。
- 后端启动时 `AdminBootstrapService` 检查 `admins` 表：
  - 已有管理员（count > 0）→ 跳过，不覆盖已修改的密码；
  - 没有管理员且配置了合法的 `ADMIN_USERNAME`（默认 `admin`）与 `ADMIN_PASSWORD` → 以 bcrypt（cost 10）生成哈希并创建 `super_admin`；
  - `ADMIN_PASSWORD` 缺失或强度不足（需 8–64 位且同时包含字母与数字）→ 仅记录错误日志并跳过，服务仍可启动但不是可用状态，修正环境变量后重新部署即可。
- 首次登录后请在管理后台「修改密码」页修改密码。

### 备份（免费版没有可靠的自动备份）

- 管理后台 → 数据与备份 → **导出 JSON**，定期下载保存（`campus-food-shops-YYYYMMDD.json`）。
- 手动逻辑备份（本机执行，需安装 PostgreSQL 客户端）：

```bash
pg_dump "postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require" \
  -Fc -f "campus-food-map-$(date +%F).dump"
```

- 恢复：`pg_restore --clean --if-exists --no-owner -d "postgresql://..." "campus-food-map-YYYY-MM-DD.dump"`，或在管理后台「数据与备份」导入 JSON。
- 建议每次批量修改或发版前手动导出一次，并保留最近 3 份备份。

---

## 三、部署 NestJS 到 Render

1. 注册并登录 Render。
2. 推荐使用仓库根目录的 `render.yaml` Blueprint（New → Blueprint → 选择仓库），已在 `deploy-free` 文档外单独提供并本地校验 YAML；也可按下表手动创建 Web Service 并连接 GitHub 仓库 `campus-food-map`。
3. 填写：

| 配置项 | 值 |
|---|---|
| Root Directory | `server` |
| Environment | `Node` |
| Build Command | `npm install --include=dev && npm run build` |
| Start Command | `node dist/main.js` |
| Instance Type | `Free` |
| Health Check Path | `/health` |

> 使用 `--include=dev` 是为了确保 Render 构建阶段能使用 `typescript`（`devDependencies`）执行 `tsc`。如果平台已安装依赖，构建命令仍可保留为 `npm install --include=dev && npm run build`。

4. 在 **Environment → Environment Variables** 逐项添加：

| 变量 | 示例 / 生成方式 | 说明 |
|---|---|---|
| `NODE_ENV` | `production` | 开启生产模式（严格 CORS、JWT 校验、trust proxy） |
| `PORT` | `3000` | 后端读取平台 `PORT` 并监听 `0.0.0.0` |
| `DATABASE_URL` | `postgresql://postgres.<ref>:<pwd>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require` | Supabase Session pooler 连接串 |
| `DB_SSL` | `true`（可省略，远程 URL 默认自动启用） | 强制 SSL |
| `DB_POOL_MAX` | `5`（可选，默认 5） | 连接池上限，避免占满免费数据库连接 |
| `JWT_SECRET` | `openssl rand -hex 32` 生成的 64 位随机串 | 必须 ≥32 位，生产环境使用示例值会拒绝启动 |
| `JWT_EXPIRES_IN` | `7d` | 登录有效期 |
| `PUBLIC_BASE_URL` | `https://<你的服务名>.onrender.com` | 上传图片返回地址前缀（未配置时自动使用 Render 的 `RENDER_EXTERNAL_URL`） |
| `UPLOAD_DIR` | `uploads` | 上传目录（Render 免费磁盘临时，测试阶段用外链） |
| `MAX_FILE_SIZE` | `5242880` | 单张图片最大字节数，默认且上限 5MB |
| `SWAGGER_ENABLED` | `false` | 生产默认关闭 `/api/docs`；需要在线接口文档时显式设为 `true` |
| `ADMIN_USERNAME` | `admin` | 首次启动创建的管理员账号 |
| `ADMIN_PASSWORD` | 自行设置强密码（8–64 位，含字母与数字） | 首次启动创建管理员用，之后改密不会同步此变量 |
| `CORS_ORIGIN` | `https://<h5项目>.pages.dev,https://<admin项目>.pages.dev` | 仅允许 H5 与管理后台域名，逗号分隔，**禁止 `*`** |
| `NODE_VERSION` | `22`（可选） | 固定 Node 版本，避免构建环境差异 |

5. 点击 **Create Web Service** 并等待部署完成。首次启动日志应出现：

```text
[Nest] ... AdminBootstrap ... 首次启动：已创建默认管理员 admin（super_admin，密码以 bcrypt 哈希保存）
[Nest] ... Bootstrap ... 服务已启动：0.0.0.0:3000
```

若日志提示建表失败，说明尚未执行第二节的建表 SQL / 迁移；完成建表后在 Render 点击 **Manual Deploy → Deploy latest commit**（或重启服务）。

### 健康检查实现（已内置于代码）

`server/src/app.controller.ts`：

```ts
export function buildHealthPayload() {
  return {
    status: 'ok',
    service: 'campus-food-map-server',
    version: '0.2.0-test',
    time: new Date().toISOString(),
  };
}

@Controller('health')
export class AppController {
  @Public()
  @Get()
  health() {
    return buildHealthPayload();
  }
}
```

`server/src/main.ts` 另外注册根路径 `/health`（不经过 `/api` 前缀，供 Render 健康检查与探活使用），返回 `{ status: 'ok', service, version, time }`；`/api/health` 返回统一结构 `{ code: 0, message: 'ok', data: {...} }`。

端口监听使用平台 `PORT`：

```ts
const port = Number(config.get<string>('PORT') || process.env.PORT) || 3000;
await app.listen(port, '0.0.0.0');
```

### 部署后依次测试

```bash
BACKEND=https://<你的服务>.onrender.com

# 1) 根健康检查（Render 健康检查路径）→ 200，{"status":"ok","service":...,"version":...}
curl --max-time 90 -i $BACKEND/health

# 2) API 健康检查（统一响应结构）
curl --max-time 90 -s $BACKEND/api/health

# 3) 公开店铺列表 → {"code":0,"data":{"list":[...],"total":...,"page":1,...}}
curl --max-time 90 -s "$BACKEND/api/shops?pageSize=5"

# 4) 分类（初始为空表时返回空数组，创建后返回分类）
curl --max-time 90 -s $BACKEND/api/categories

# 5) Swagger（生产默认关闭，SWAGGER_ENABLED=false 时返回 404；设为 true 后为 200）
curl --max-time 90 -o /dev/null -w "docs=%{http_code}\n" $BACKEND/api/docs
curl --max-time 90 -o /dev/null -w "docs-json=%{http_code}\n" $BACKEND/api/docs-json
```

- Render 免费实例闲置约 15 分钟会休眠，**首次访问可能等待 30–60 秒**，建议 `curl --max-time 90`。
- 首次部署建议通过管理后台新增并上架 1 家店铺，再验证 `/api/shops` 返回数据。

---

## 四、CORS 配置

生产环境只允许 H5 与管理后台的两个正式域名，**不使用 `origin: '*'`**；`localhost` / `127.0.0.1` 与非白名单来源不会收到 `Access-Control-Allow-Origin` 响应头。

`server/src/main.ts` 核心逻辑（已实现）：

```ts
const isProduction = process.env.NODE_ENV === 'production';
const primaryCorsOrigin = (config.get<string>('CORS_ORIGIN') || '').trim();
const rawCorsOrigins = primaryCorsOrigin || (config.get<string>('CORS_ORIGINS') || '');
let whitelist = rawCorsOrigins
  .split(',')
  .map((item) => item.trim().replace(/\/+$/, ''))
  .filter(Boolean);

if (isProduction && whitelist.includes('*')) {
  whitelist = whitelist.filter((item) => item !== '*'); // 忽略通配符
}

app.enableCors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const normalized = origin.trim().replace(/\/+$/, '');
    if (whitelist.includes(normalized)) return callback(null, true);
    if (!isProduction) {
      // 非生产环境：放行 localhost / 127.0.0.1 任意端口与局域网私有网段（10.x / 172.16-31.x / 192.168.x）
      // ...
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
  optionsSuccessStatus: 204,
  maxAge: 86400,
});
```

Render 环境变量示例：

```env
CORS_ORIGIN=https://campus-food-map-h5.pages.dev,https://campus-food-map-admin.pages.dev
```

验证方法：

```bash
# 允许的域名 → 响应头含 Access-Control-Allow-Origin: https://campus-food-map-h5.pages.dev
curl -s -o /dev/null -D - -H "Origin: https://campus-food-map-h5.pages.dev" "$BACKEND/api/shops?pageSize=1" | grep -i "access-control-allow-origin\|HTTP/"

# 非白名单 → 无 Access-Control-Allow-Origin 头
curl -s -o /dev/null -D - -H "Origin: https://evil.example.com" "$BACKEND/api/shops?pageSize=1" | grep -i "access-control-allow-origin\|HTTP/"

# 预检请求 → 204 且带允许头
curl -s -o /dev/null -D - -X OPTIONS \
  -H "Origin: https://campus-food-map-admin.pages.dev" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: content-type,authorization" \
  "$BACKEND/api/auth/login" | grep -i "HTTP/\|access-control"
```

- 修改 `CORS_ORIGIN` 后需在 Render 保存并等待服务重启生效。
- Cloudflare Pages 的 Preview 部署域名（如 `https://<hash>.<project>.pages.dev`）与 Production 域名不同；如需在预览域名调试，请一并加入 `CORS_ORIGIN`（或仅使用正式域名）。
- 本地开发继续兼容旧变量 `CORS_ORIGINS`；当 `CORS_ORIGIN` 已配置时不再读取旧变量。

---

## 五、部署管理后台（Cloudflare Pages）

1. 登录 Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**，选择 GitHub 仓库。
2. 构建设置：

| 配置项 | 值 |
|---|---|
| Project name | `campus-food-map-admin`（示例，最终域名 `https://campus-food-map-admin.pages.dev`） |
| Production branch | `main` |
| Root directory | `admin` |
| Build command | `npm run build` |
| Build output directory | `dist` |

3. **Environment variables（Production）**：

| 变量 | 值 |
|---|---|
| `VITE_API_BASE_URL` | `https://<你的 Render 服务>.onrender.com/api` |
| `NODE_VERSION` | `22` |

4. 保存并部署。构建日志中可见 `dist/_redirects` 与 `dist/index.html` 已生成。

### 刷新 404 处理

- 管理后台路由为 hash 模式（`createWebHashHistory`），刷新不会 404。
- 同时已按部署要求添加 `admin/public/_redirects`（Vite 构建时自动复制到 `dist/_redirects`）：

```text
/*    /index.html   200
```

- 若以后改为 history 模式，请同时把 `admin/vite.config.js` 的 `base` 从 `'./'` 改为 `'/'`，以确保回退到 `/index.html` 后静态资源路径正确。

### 部署后测试

按顺序在 `https://<admin项目>.pages.dev` 验证：

1. 打开登录页，使用 `ADMIN_USERNAME` / `ADMIN_PASSWORD` 登录（首次登录后到「修改密码」页修改密码并重新登录）。
2. 新增店铺 → 保存（新增**固定为 `pending`**，不会直接公开）→ 在「店铺审核」页查看完整信息后点击「审核通过」→ 在 `/api/shops` 中才能查到该店铺；「驳回」必须填写原因。
3. 编辑店铺 → 修改名称/价格/推荐菜 → 保存。
4. 新增图片：在「封面图片」直接粘贴 HTTPS 外链 URL 保存；或测试上传（≤5MB，jpg/jpeg/png/webp）。
5. 上架 / 下架切换与重新审核：已上架店铺编辑保存后会回到 `pending` 并从 `/api/shops` 隐藏，需重新审核通过；「下架」后 `/api/shops` 不再返回该店铺；待审核 / 已驳回店铺同样不返回。
5.1. 榜单管理：新建榜单（默认草稿）→ 详情页添加已上架店铺（下拉只列出 `published` 店铺，重复添加会被拒绝）→ 修改推荐理由 / 上移下移 → 发布前检查（标题、至少一个店铺、全部已上架）→ 发布后公开 `/api/rankings` 可见；下线 / 删除前有二次确认。
6. 分类管理：新增、编辑、排序；有店铺的分类删除会被拒绝（409）。
7. 退出登录 → 再次访问应跳转登录页。
8. 在任意页面按 F5 刷新 → 正常显示，不出现 404。
9. 浏览器 Console 无 CORS / 网络错误（若报 CORS，检查 Render 的 `CORS_ORIGIN` 是否包含该管理后台域名）。

---

## 六、部署 H5 用户端（Cloudflare Pages）

1. 新建一个独立的 Pages 项目（**不要与管理后台共用**）：

| 配置项 | 值 |
|---|---|
| Project name | `campus-food-map-h5`（示例，最终域名 `https://campus-food-map-h5.pages.dev`） |
| Production branch | `main` |
| Root directory | `app` |
| Build command | `npm run build:h5` |
| Build output directory | `dist/build/h5` |

2. **Environment variables（Production）**：

| 变量 | 值 |
|---|---|
| `VITE_API_BASE_URL` | `https://<你的 Render 服务>.onrender.com/api` |
| `NODE_VERSION` | `22` |

3. 部署后检查：
   - 构建日志应成功输出 `DONE  Build complete.`，产物包含 `_redirects` 与 HTTPS 接口地址。
   - 若本次构建失败并提示 `生产构建要求 VITE_API_BASE_URL 使用 HTTPS 地址`，说明环境变量或 `.env.production` 里仍是 `http://`；改为 `https://` 后重新部署。
   - 若提示 `生产构建禁止使用本地调试地址`，说明配置了 `localhost` / `127.0.0.1`，改为 Render HTTPS 域名。

### 路由回退

- H5 使用 hash 路由（`manifest.json` 中 `h5.router.mode: "hash"`），页面地址为 `/#/pages/index/index` 形式，刷新不会 404。
- 已添加 `app/public/_redirects`，并由 `app/vite.config.js` 的构建钩子复制到 `dist/build/h5/_redirects`（UniApp H5 不会自动复制 `public/`）：

```text
/*    /index.html   200
```

### 部署后测试

1. 打开 `https://<h5项目>.pages.dev`，首页应展示已上架店铺（在 Render 后台新增并上架后可见）。
2. 分类筛选、关键词搜索、排序正常。
3. 点击店铺进入详情页，推荐菜、营业时间、标签显示正常。
4. 断网 / 接口不可达时刷新：显示本地缓存并提示「离线缓存 · 最后同步 …」；清除站点数据后再断网访问：显示内置示例数据。
5. 设置页 →「设置接口地址」显示当前线上 HTTPS 接口地址；可查看版本 `v0.3.0`。
5.1. 榜单模块：首页显示「校园榜单」（热门 / 最新 / 全部榜单入口）；榜单列表支持下拉刷新、上拉加载；榜单详情展示店铺名称、分类、位置、价格、评分、推荐理由，点击进入店铺详情；断网时读取榜单缓存并提示，无缓存时显示空态而非整页空白。
6. 手机浏览器（或 DevTools 手机视口）检查：无横向滚动，悬浮胶囊导航与全屏菜单正常。
7. 收藏、随机推荐、导出收藏 JSON、JSON 导入、清除店铺缓存均正常。
8. 如页面仍显示示例数据：确认 Cloudflare 构建环境变量已设置并在修改后**重新触发一次部署**（Vite 环境变量在构建期内联）。

> 注意：`.env.production` 中保留的是占位地址 `https://your-backend.onrender.com/api`；Cloudflare Pages 环境变量优先级更高。本地 `npm run build:h5` 前请把 `app/.env.production` 改为真实 Render 地址。本地联调时如果创建了 `.env.local`（局域网 HTTP 地址），执行生产构建前请删除或改为 HTTPS，否则会被构建校验拦截（这是有意防止调试地址进入正式包）。

---

## 七、配置并云打包 Android APK（HBuilderX）

v0.2 线上包必须使用线上 **HTTPS** 接口，不使用 `127.0.0.1`、`localhost`、`41485` 等调试地址。

### 1. 打包前配置

1. 编辑 `app/.env.production`：

```env
VITE_API_BASE_URL=https://<你的 Render 服务>.onrender.com/api
```

2. 确认 `app/.env.local` 不存在，或其中不是局域网 / HTTP 地址（否则生产构建会被 `vite.config.js` 校验拦截）。
3. 检查 `app/src/pages.json`：第一项为 `pages/index/index`。
4. 检查 `app/src/manifest.json`：
   - 仅配置 `android.permission.INTERNET`（无存储等无关权限）；
   - `app-plus.distribute.android.usesCleartextTraffic` 为 `false`（正式测试包仅允许 HTTPS；开发调试使用标准基座 + `.env.development`）；
   - `versionName` 为 `v0.3.0`，`versionCode` 为 `300`（v0.2 时为 `v0.2.0-test` / `200`）；
   - `appid` 已配置真实值 `__UNI__EE3DA10`；更换 DCloud 账号时需在 HBuilderX 中重新获取 AppID 后再云打包；
5. 正式包运行时也会强制 HTTPS：`app/src/api/request.js` 在正式构建（`import.meta.env.PROD`）中会忽略非 HTTPS 接口地址，设置页也不允许保存 `http://`（开发调试模式才允许填写局域网地址）。
6. 全局检查源码无以下内容：

```bash
grep -rn "web-view\|127\.0\.0\.1\|localhost\|41485" app/src || echo "OK：源码无 WebView / 本地调试地址"
```

> UniApp 框架产物中会内置 `web-view` 组件名注册（H5 打包产物可见），但 `app/src` 页面与模板中未使用 `<web-view>`。

7. 本地先验证 App 资源可编译（不需要生成 APK）：

```bash
cd app
npm install
npm run build:app
```

### 2. HBuilderX 云打包步骤

1. 打开 HBuilderX（App 开发版）并登录 DCloud 账号。
2. **文件 → 导入 → 从本地目录导入**，选择整个 `campus-food-map/app` 目录（不是 `src`）。
3. 打开 `app/src/manifest.json` → **基础配置** → 点击「重新获取 AppID」。
4. 确认 `app/.env.production` 的 `VITE_API_BASE_URL` 是 Render 的 HTTPS 地址（云打包发行模式读取 `.env.production`）。
5. 菜单 **发行 → 原生 App-云打包**：
   - 平台勾选 Android；
   - 证书选择「使用 DCloud 公用测试证书」；正式发布改用自有签名证书；
   - 打包类型选择正式版；
   - 提交打包，等待云端完成并下载 APK。
6. 将下载的 APK 重命名为 `campus-food-map-v0.2.0-test.apk`（或与版本号一致）。

> 本仓库环境没有 DCloud 账号与云打包通道，实际执行 `cli pack` 返回 `user not login`，因此无法直接产出原生 APK；必须由你登录 HBuilderX 后按以上步骤生成。仓库不再包含自建 WebView 壳 APK，详见 `docs/cloud-build-v0.2.0-test.md`。

### 3. 安装与验收

1. **先卸载旧版测试 APK**（v0.1 / 旧壳包 / 不同签名的测试包），避免安装冲突。
2. 安装新 APK，连接网络打开：
   - 首页为原生 UniApp 页面（`pages/index/index`），不出现 `127.0.0.1:41485/index.html` 或 `net::ERR_HTTP_RESPONSE_CODE_FAILURE`；
   - 首次打开能拉取线上已上架店铺（需 Render 已唤醒，首次可能等待数十秒）；
   - 打开飞行模式后重新进入：显示本地缓存；清除应用数据且断网后进入：显示内置示例数据；
   - 设置页「设置接口地址」显示当前 HTTPS 接口地址。
3. 可选的包体静态检查（本地构建产物）：

```bash
grep -rno "127\.0\.0\.1\|localhost\|41485" app/dist/build/h5 || echo "OK：H5 产物无本地调试地址"
grep -rho "https://[^\"' ]*api" app/dist/build/h5/assets/*.js | sort -u
```

---

## 八、部署检查清单

> 代码侧已完成的项可直接对照文件确认；平台操作项需你在 GitHub / Supabase / Render / Cloudflare / HBuilderX 控制台完成后勾选。

### 仓库与安全

- [ ] GitHub 仓库创建完成，`main` 分支已推送
- [ ] `.env` 未上传（`git ls-files | grep -E '(^|/)\.env$'` 无输出）；`node_modules/`、`dist/`、`uploads/` 未入库
- [ ] `JWT_SECRET` 使用 `openssl rand -hex 32` 随机生成，未写入代码或文档
- [ ] `DATABASE_URL`、`ADMIN_PASSWORD` 仅保存在平台环境变量，未提交 GitHub

### Supabase

- [ ] 项目已创建，数据库密码已妥善保存
- [ ] 六张表已创建（SQL Editor 执行 `docs/database.md` 建表 SQL，或本地 `npm run migration:run`）
- [ ] **v0.3.0**：已执行迁移 SQL `server/sql/migrations/20261228_v0_3_0_shop_review_and_rankings.sql`，`shops` 新增 `review_note / reviewed_at / reviewed_by`，`rankings` / `ranking_items` 结构与唯一约束 `uq_ranking_shop` 已更新，历史 `published` 店铺保持上架
- [ ] 管理员未写入公开 SQL；Render 首次启动日志显示已用 bcrypt 创建默认管理员
- [ ] 已在管理后台修改默认管理员密码
- [ ] 已执行一次 JSON 导出备份 / `pg_dump` 手动备份

### Render 后端

- [ ] Root Directory=`server`，Build=`npm install --include=dev && npm run build`，Start=`node dist/main.js`，Health Check Path=`/health`
- [ ] 环境变量齐全：`NODE_ENV=production`、`PORT`、`DATABASE_URL`、`JWT_SECRET`、`JWT_EXPIRES_IN`、`UPLOAD_DIR`、`MAX_FILE_SIZE`、`PUBLIC_BASE_URL`、`ADMIN_USERNAME`、`ADMIN_PASSWORD`、`CORS_ORIGIN`、`SWAGGER_ENABLED`
- [ ] 健康检查正常：`GET https://<backend>/health` 返回 200 且 `status="ok"`；`GET /api/health` 返回 200 且 `code=0`
- [ ] `/api/shops` 返回 JSON（初始可为空列表，上架后包含数据）
- [ ] Swagger 行为符合配置：`SWAGGER_ENABLED=false` 时 `/api/docs` 返回 404；设为 `true` 时 `/api/docs` 返回 200
- [ ] 管理接口未带 Token 返回 401；带 Token 可正常访问
- [ ] CORS 仅允许指定域名：允许的 H5 / 管理后台 Origin 返回 `Access-Control-Allow-Origin`，其他来源无该响应头；生产环境不放行 `localhost`
- [ ] 生产环境健康检查根路径不会被限流 / 鉴权拦截

### 管理后台（Cloudflare Pages）

- [ ] 独立 Pages 项目：Root=`admin`，Build=`npm run build`，Output=`dist`，环境变量 `VITE_API_BASE_URL` 指向 Render `/api`
- [ ] 管理员可以登录、退出登录
- [ ] 新增店铺后公开接口 `/api/shops` 可以查询（状态为 `published`）
- [ ] 编辑店铺、上架 / 下架正常；下架与待审核店铺不在公开接口显示
- [ ] **v0.3.0**：店铺审核页可查看待审核 / 已驳回列表、完整信息、通过、驳回（原因必填）、下架、重新提交；已上架店铺编辑提示「修改后需重新审核」并回到待审核；概览显示待审核数量
- [ ] **v0.3.0**：榜单管理可新建 / 编辑 / 删除、添加（仅已上架店铺）/ 移除店铺、修改推荐理由、上移下移 / 拖拽排序、上传封面、发布前检查、发布 / 下线、状态筛选与标题搜索、列表显示店铺数量
- [ ] 分类管理正常；有店铺的分类无法删除
- [ ] 封面支持 HTTPS 外链；上传图片功能正常（注意 Render 免费磁盘重启后上传文件会丢失）
- [ ] 刷新页面不出现 404（`_redirects` 已部署，hash 路由正常）

### H5 用户端（Cloudflare Pages）

- [ ] 独立 Pages 项目：Root=`app`，Build=`npm run build:h5`，Output=`dist/build/h5`，环境变量 `VITE_API_BASE_URL` 指向 Render `/api`
- [ ] 店铺列表、分类筛选、关键词搜索、店铺详情正常
- [ ] **v0.3.0**：首页「校园榜单」（热门 / 最新 / 入口）、榜单列表（下拉刷新、上拉加载）、榜单详情（推荐理由、点击店铺进详情）正常，只显示已发布榜单与已上架店铺
- [ ] **v0.3.0**：断网时榜单列表 / 详情读取缓存并提示；无缓存显示空态，不整页空白
- [ ] 网络异常时读取本地缓存并提示离线；无缓存时显示内置示例数据
- [ ] 手机端显示正常（无横向滚动、导航与菜单可用）
- [ ] 设置页显示线上 HTTPS 接口地址与版本号

### Android APK（HBuilderX 云打包）

- [ ] `app/.env.production` 已改为 Render 的 HTTPS 地址；构建校验通过（非 HTTP、非本地地址）
- [ ] 不使用 `<web-view>` 加载本地或调试页面；首页为 `pages/index/index`
- [ ] `manifest.json` 已配置 `INTERNET` 权限并已重新获取 AppID
- [ ] 云打包前已卸载旧 APK（签名不同）
- [ ] APK 启动后不包含 / 不请求 `127.0.0.1:41485`、`localhost` 等调试地址
- [ ] APK 可拉取线上 HTTPS 接口数据；断网显示缓存；无缓存显示内置示例
- [ ] 本地缓存、收藏、随机推荐、JSON 导出 / 导入正常

### 备份与运维

- [ ] 已通过管理后台「数据与备份 → 导出 JSON」完成一次备份
- [ ] 已记录 Supabase 手动 `pg_dump` 备份命令与恢复流程
- [ ] 已了解 Render 免费实例会休眠、Supabase 免费版长期不活跃可能暂停

---

## 九、免费方案限制与注意事项

- **Render 休眠**：免费 Web Service 闲置后休眠，首次请求需要等待 30–60 秒（前端已设置请求超时与本地缓存回退；首次唤醒失败时可下拉刷新或点击「刷新数据」重试）。
- **Supabase 暂停**：免费项目长期不活跃可能被暂停，需要到控制台手动恢复；恢复后检查连接。
- **数据库备份**：免费版没有可靠的自动备份，必须定期导出 JSON / 手动 `pg_dump`。
- **网络访问**：Render / Cloudflare Pages / Supabase 在国内访问可能不稳定；校园用户访问慢时优先排查网络，不要误判为代码问题。
- **图片存储**：Render 免费磁盘为临时文件系统，重启或重新部署后 `uploads/` 丢失；测试阶段请使用 HTTPS 外链图片（管理后台已支持直接填写 URL），后续切换 Supabase Storage（可再增加上传适配器，返回 URL 写入 `shops.image_url`）。
- **管理后台安全**：没有公开注册接口；请勿在公开场合暴露管理后台地址或弱密码；务必修改默认密码。
- **生产配置校验**：生产环境未配置足够强的 `JWT_SECRET` 时后端会拒绝启动；`CORS_ORIGIN=*` 会被忽略并记录警告。
- **合规**：正式运营前需补充隐私政策、用户协议与内容审核机制。
- **额度变化**：免费额度与政策以各平台最新说明为准。

---

## 十、常见问题排查

| 现象 | 排查与处理 |
|---|---|
| Render 日志 `AdminBootstrap ... 失败` | 尚未建表。先在 Supabase SQL Editor 执行 `docs/database.md` 建表 SQL，或本地跑 `migration:run`，再重启服务 |
| 没有创建管理员，登录提示用户名或密码错误 | 检查 Render 是否配置 `ADMIN_PASSWORD`（8–64 位且含字母与数字）与 `ADMIN_USERNAME`；管理员只在 `admins` 表为空时创建，修正环境变量后重新部署 |
| 后端启动报 `生产环境必须配置 JWT_SECRET` | `JWT_SECRET` 少于 32 位或仍是示例值；用 `openssl rand -hex 32` 重新生成 |
| 数据库连接超时 / `ENOTFOUND` / SSL 错误 | 改用 Supabase **Session pooler** 连接串（端口 5432）；密码做 URL 编码；确认带有 `sslmode=require` 或 `DB_SSL=true` |
| 管理后台或 H5 报 CORS 错误 | 确认 Render `CORS_ORIGIN` 精确包含对应 Pages 域名（`https://xxx.pages.dev`），保存后等待服务重启；检查是否使用了 Preview 域名 |
| 管理后台刷新 404 | 确认部署产物 `dist/_redirects` 存在；当前 hash 路由刷新应正常，若改为 history 模式需同时把 `base` 改为 `'/'` |
| H5 一直显示示例数据 | 检查 Cloudflare Pages 构建环境变量 `VITE_API_BASE_URL` 是否配置为 Render HTTPS 地址，并在修改后重新部署；浏览器 Network 查看是否请求了正确地址 |
| H5 构建失败提示「生产构建要求 HTTPS」 | 检查 `.env.production`、`.env.local` 与 Cloudflare 环境变量，全部改为 `https://` 开头；删除残留的局域网 HTTP 配置 |
| Render 构建报 `tsc: not found` | Build Command 使用 `npm install --include=dev && npm run build` |
| 上传图片后一段时间地址失效 | Render 免费磁盘不持久化；改用 HTTPS 外链图片，或后续迁移 Supabase Storage |

---

## 十一、v0.3.0 升级部署（从 v0.2 到 v0.3）

> 线上地址沿用：后端 Railway `https://campus-food-map-api-production.up.railway.app`、管理后台 `https://campus-food-map-admin.pages.dev`、H5 `https://campus-food-map-h5.pages.dev`、数据库 Supabase（`DATABASE_URL` 指向的现有项目）。顺序不可颠倒：**先迁移数据库，再部署后端，最后部署两个前端并做线上测试，全部通过后再云打包 APK**。

### 1. 数据库正式迁移（Supabase）

1. 打开 Supabase 控制台 → **SQL Editor → New query**。
2. 复制仓库 `server/sql/migrations/20261228_v0_3_0_shop_review_and_rankings.sql` 全文执行（等价内容见 `docs/database.md` 第四节；全新库直接执行 `server/sql/schema.sql`）。
3. 迁移脚本只做增量变更，不插入管理员、不写入任何密码：
   - `shops` 增加 `review_note`、`reviewed_at`、`reviewed_by` 及外键 `fk_shops_reviewed_by`（`admins(id) ON DELETE SET NULL`）；
   - 历史 `published` 店铺保持上架，其余历史状态保持不变；
   - `rankings` 增加 `cover_image`、`sort`、`updated_at`，旧 `type / cover_url / published_at` 数据迁移后清理；
   - `ranking_items` 增加 `updated_at` 与唯一约束 `uq_ranking_shop (ranking_id, shop_id)`，重复数据先行去重；
   - 补齐 `set_updated_at` 触发器（`rankings`、`ranking_items`）。
4. 在 Table Editor 核对 `shops`、`rankings`、`ranking_items` 三张表的新列与索引；公开 SQL 中不写管理员密码。
5. 迁移前建议先用管理后台「数据与备份 → 导出 JSON」或 `pg_dump` 备份。

```bash
# 方式二：本地用 psql 执行（连接串使用 Supabase Session pooler）
psql "postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require" \
  -f server/sql/migrations/20261228_v0_3_0_shop_review_and_rankings.sql
```

### 2. 重新部署后端（Railway）

```bash
cd server
npm run build                       # 确认编译通过
railway up --service campus-food-map-api --detach   # 在 server/ 目录上传，沿用已配置的环境变量
```

- 确认环境变量无新增必填项；`synchronize` 仍固定为 `false`（只走迁移/SQL），生产环境 `SWAGGER_ENABLED` 默认关闭。
- 部署完成后验证：

```bash
BACKEND=https://campus-food-map-api-production.up.railway.app
curl -s "$BACKEND/health"                          # version 应为 "0.3.0"
curl -s "$BACKEND/api/rankings?page=1&pageSize=10" # {"code":0,...}
curl -s -o /dev/null -w "%{http_code}\n" "$BACKEND/api/admin/shops?status=pending"  # 未带 Token → 401
```

### 3. 重新部署管理后台与 H5（Cloudflare Pages）

```bash
# 管理后台：必须以内联的线上接口地址重新构建（否则 baseURL 会回退为 /api）
cd admin
VITE_API_BASE_URL=https://campus-food-map-api-production.up.railway.app/api npm run build
grep -rl "campus-food-map-api-production.up.railway.app" dist/assets | head -1   # 应能匹配到产物

# H5：读取 app/.env.production（已配置 Railway HTTPS 地址），生产构建校验通过
cd ../app
npm run build:h5
grep -rl "campus-food-map-api-production.up.railway.app" dist/build/h5/assets | head -1
```

```bash
# 部署到 Cloudflare Pages（两个独立项目）
wrangler pages deploy admin/dist --project-name campus-food-map-admin --branch main --commit-dirty=true
wrangler pages deploy app/dist/build/h5 --project-name campus-food-map-h5 --branch main --commit-dirty=true
```

- 部署产物应包含 `_redirects`；H5 产物不得出现 `127.0.0.1` / `localhost` / `41485`（`web-view` 仅允许出现在 UniApp 运行时组件名清单中）。

### 4. 线上测试（全部通过后再打包 APK）

| 类别 | 检查要点 | 结果 |
|---|---|---|
| 线上接口·审核 | 未登录访问审核接口 401；新增店铺固定 `pending`（带 `status` 400）；待审核店铺不出现在 `/api/shops`；`GET /api/admin/shops?status=pending` 可筛选；驳回原因必填 / 空白 / 超长 400；驳回后公开不可见、管理端显示原因；已驳回店铺编辑后回到 `pending` 并清空原因；`resubmit` 幂等；`approve` 记录审核人与时间、公开可见且重复通过 400；已上架编辑转 `pending` 并从公开隐藏；`offline` 后需 `resubmit` 才能 `approve`；已上架不可直接驳回 400；榜单只能添加 `published` 店铺 | 见 `docs/deploy-status-v0.3.0.md` |
| 线上接口·榜单 | 管理端全部接口未登录 401；新建默认 `draft`/`sort=0`，直接传 `published` 400；管理列表状态筛选 / 标题搜索 / 分页 / `itemCount`；添加不存在店铺 404、未上架店铺 400、重复添加 400；修改理由与排序；三种批量排序写法；标题为空 / 无店铺 / 含下架店铺发布均 400 且提示原因；发布后公开列表与详情可见（只含已上架店铺、按 `sort` 升序）；下线后公开 404，再发布恢复；删除榜单级联条目；删除店铺同步清理榜单条目；公开列表 `sortBy=sort\|latest` 排序与分页 | 见 `docs/deploy-status-v0.3.0.md` |
| 线上管理后台 UI | 概览待审核数量 / 榜单统计；店铺审核页 Tab、完整信息、通过确认、驳回原因必填、已驳回显示原因、编辑已上架提示重新审核、下架 / 重新提交 / 删除二次确认；榜单列表店铺数量、状态筛选、标题搜索、新建上传封面、添加店铺下拉仅已上架、上移下移、修改推荐理由、发布前检查、发布 / 下线 / 删除二次确认；Console 与接口无错误 | 见 `docs/deploy-status-v0.3.0.md` |
| 线上 H5 UI | 首页热门 / 最新 / 入口；榜单列表分页与下拉刷新、上拉加载；详情字段与顺序、推荐理由、点击店铺进详情；断网缓存与 toast；无缓存空态；无 `web-view` / `iframe` / `127.0.0.1` / `localhost` / `41485` / `index.html`；Console 与页面无错误 | 见 `docs/deploy-status-v0.3.0.md` |
| 数据清理 | 测试用店铺与榜单在测试结束后删除，保留线上历史 8 家已上架店铺与示例分类 | — |

完整命令与逐项输出记录见 [`docs/deploy-status-v0.3.0.md`](./deploy-status-v0.3.0.md)。

### 5. Android APK 云打包（线上测试通过后）

1. 确认 `app/src/manifest.json`：`versionName` 为 `v0.3.0`、`versionCode` 为 `300`、appid `__UNI__EE3DA10`、仅 `INTERNET` 权限、`usesCleartextTraffic: false`、`app/.env.production` 为 Railway HTTPS 地址。
2. 使用 HBuilderX CLI（无界面环境加 `xvfb-run -a` 与 `LD_LIBRARY_PATH=/opt/HBuilderX`），DCloud 账号需完成**手机号验证**：

```bash
export LD_LIBRARY_PATH=/opt/HBuilderX
xvfb-run -a /opt/HBuilderX/cli user info
# 使用云端证书（DCloud 公用测试证书已下线，改用云端证书 androidpacktype 3）
xvfb-run -a /opt/HBuilderX/cli pack \
  --project /workspace/campus-food-map/app \
  --platform android \
  --android.packagename com.campus.foodmap \
  --android.androidpacktype 3 \
  --ignoreWarnings true
```

3. 也可在 HBuilderX 图形界面 **发行 → 原生 App-云打包**：平台勾选 Android，证书选择云端证书 / 自有证书，打包类型正式版，提交后等待云端完成并下载 APK。
4. 安装验收：先卸载旧版（签名不同）；打开后首页为原生 UniApp 页面、能拉取线上 HTTPS 接口、无 `127.0.0.1:41485/index.html`、断网显示缓存、无缓存显示示例数据；首页显示「校园榜单」并可进入榜单列表 / 详情；设置页显示 `v0.3.0` 与线上 HTTPS 接口地址。详见 `docs/cloud-build-v0.2.0-test.md` 与 v0.3.0 部署记录。
| 首次请求很慢 / 502 | Render 免费实例休眠唤醒需要时间，等待后重试；`curl --max-time 90` 验证 |

---

## 十二、v0.4.0 升级部署（从 v0.3 到 v0.4）

> 线上地址沿用：后端 Railway `https://campus-food-map-api-production.up.railway.app`、管理后台 `https://campus-food-map-admin.pages.dev`、H5 `https://campus-food-map-h5.pages.dev`、数据库 Supabase（`DATABASE_URL` 指向的现有项目）。顺序不可颠倒：**先迁移数据库，再部署后端，最后部署两个前端并做线上测试，全部通过后再云打包 APK**。

### 1. 数据库正式迁移（Supabase）

1. 打开 Supabase 控制台 → **SQL Editor → New query**。
2. 复制仓库 `server/sql/migrations/20261228_v0_4_0_reviews_and_votes.sql` 全文执行（等价内容见 `docs/database.md`；全新库直接执行 `server/sql/schema.sql`）。
3. 迁移脚本只做增量变更，不修改既有数据、不插入管理员或密码：
   - 新增 `reviews` 表（评价）与 3 个索引 `idx_reviews_shop_status_created`、`idx_reviews_status_created`、`idx_reviews_device_shop`；
   - 新增 `votes` 表（投票）与唯一约束 `uq_vote_shop_device_date (shop_id, device_id, vote_date)`、索引 `idx_votes_shop_date`、`idx_votes_date`；
   - 两表外键均指向 `shops(id) ON DELETE CASCADE`（删除店铺时级联删除评价与投票）；
   - 补齐 `set_updated_at` 触发器 `trg_reviews_updated_at`；
   - Supabase `anon` / `authenticated` 角色对两表关闭直接访问（RLS + `REVOKE ALL`）。
4. 在 Table Editor 核对 `reviews`、`votes` 两张表与约束存在；原有 8 家 `published` 店铺与示例榜单保持不变。
5. 迁移前建议先用管理后台「数据与备份 → 导出 JSON」或 `pg_dump` 备份。

```bash
# 方式二：本地用 psql 执行（连接串使用 Supabase Session pooler）
psql "postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require" \
  -f server/sql/migrations/20261228_v0_4_0_reviews_and_votes.sql
```

### 2. 重新部署后端（Railway）

```bash
cd server
npm run build                       # 确认编译通过
railway up --service campus-food-map-api --detach   # 在 server/ 目录上传，沿用已配置的环境变量
```

- 确认环境变量无新增必填项；`synchronize` 仍固定为 `false`（只走迁移/SQL），生产环境 `SWAGGER_ENABLED` 默认关闭。
- 部署完成后验证：

```bash
BACKEND=https://campus-food-map-api-production.up.railway.app
curl -s "$BACKEND/health"                             # version 应为 "0.4.0"
curl -s "$BACKEND/api/shops/1/reviews?page=1&pageSize=5"   # {"code":0,...}
curl -s -o /dev/null -w "%{http_code}\n" "$BACKEND/api/admin/reviews"   # 未带 Token → 401
curl -s -o /dev/null -w "%{http_code}\n" "$BACKEND/api/admin/votes/stats"   # 未带 Token → 401
```

### 3. 重新部署管理后台与 H5（Cloudflare Pages）

```bash
# 管理后台：必须以内联的线上接口地址重新构建（否则 baseURL 会回退为 /api）
cd admin
VITE_API_BASE_URL=https://campus-food-map-api-production.up.railway.app/api npm run build
grep -rl "campus-food-map-api-production.up.railway.app" dist/assets | head -1   # 应能匹配到产物

# H5：读取 app/.env.production（已配置 Railway HTTPS 地址），生产构建校验通过
cd ../app
npm run build:h5
grep -rl "campus-food-map-api-production.up.railway.app" dist/build/h5/assets | head -1
```

```bash
# 部署到 Cloudflare Pages（两个独立项目）
wrangler pages deploy admin/dist --project-name campus-food-map-admin --branch main --commit-dirty=true
wrangler pages deploy app/dist/build/h5 --project-name campus-food-map-h5 --branch main --commit-dirty=true
```

- 部署产物应包含 `_redirects`；H5 产物不得出现 `127.0.0.1` / `localhost` / `41485`（`web-view` 仅允许出现在 UniApp 运行时组件名称清单中）。

### 4. 线上测试（全部通过后再打包 APK）

| 类别 | 检查要点 | 结果 |
|---|---|---|
| 线上接口·评价 | 公开列表仅 `published` 评价且不返回 `deviceId / status`；提交校验（`deviceId` 非法 / 评分越界 / 内容为空 / 超 300 字 / 昵称超 20 字 / 传 `status` 等多余字段 400）；提交成功并公开可见、店铺 `reviewCount / reviewAvg` 更新；同设备同日重复评价 400；下架 / 待审核店铺 404；管理端列表字段与 `deviceId` 脱敏、状态与评分筛选、关键词搜索、隐藏 / 恢复后公开与统计变化、回复 / 修改 / 清空（`repliedAt` 置空）、删除；未登录管理接口 401 | 见 `docs/deploy-status-v0.4.0.md` |
| 线上接口·投票 | 投票成功 `voteCount / todayVoteCount / hasVotedToday` 更新；同设备同日重复投票 400；取消后今日票数回落、未投时取消 404、取消后可重投；详情带 `deviceId` 返回 `hasVotedToday`；管理端投票统计汇总与排名、关键词只过滤列表；未登录 401；删除店铺级联删除评价与投票 | 见 `docs/deploy-status-v0.4.0.md` |
| 线上管理后台 UI | 概览社区统计与入口；评价与投票页 Tab 计数；评价列表字段与脱敏设备；状态 / 评分 / 关键词筛选与重置；回复 / 修改 / 清空；隐藏 / 恢复并校验公开接口；删除二次确认；投票统计汇总卡、排名、搜索、空态；1440 宽无横向溢出；Console 与接口无错误 | 见 `docs/deploy-status-v0.4.0.md` |
| 线上 H5 UI | 详情页投票面板与评价区；投票（票数 +1、按钮文案、刷新保持）→ 取消；空内容校验；4 星提交（列表增加、均分与计数更新、刷新保持）；同设备重复评价 toast；断网读缓存（详情 / 票数 / 评价 + 离线缓存提示）；删缓存断网失败态与「重新加载」；恢复联网重新加载；断网无缓存空态；无 `web-view` / `iframe` / `127.0.0.1` / `localhost` / `41485` / `index.html`；Console 与页面无错误 | 见 `docs/deploy-status-v0.4.0.md` |
| 数据清理 | 测试评价与测试投票在测试结束后删除，保留线上 8 家已上架店铺与 3 条示例榜单 | — |

完整命令与逐项输出记录见 [`docs/deploy-status-v0.4.0.md`](./deploy-status-v0.4.0.md)。

### 5. Android APK 云打包（线上测试通过后）

1. 确认 `app/src/manifest.json`：`versionName` 为 `v0.4.0`、`versionCode` 为 `400`、appid `__UNI__EE3DA10`、仅 `INTERNET` 权限、`usesCleartextTraffic: false`、`app/.env.production` 为 Railway HTTPS 地址。
2. 使用 HBuilderX CLI（无界面环境加 `xvfb-run -a` 与 `LD_LIBRARY_PATH=/opt/HBuilderX`），DCloud 账号需完成**手机号验证**：

```bash
export LD_LIBRARY_PATH=/opt/HBuilderX
xvfb-run -a /opt/HBuilderX/cli user info
# 使用云端证书（DCloud 公用测试证书已下线，改用云端证书 androidpacktype 3）
xvfb-run -a /opt/HBuilderX/cli pack \
  --project /workspace/campus-food-map/app \
  --platform android \
  --android.packagename com.campus.foodmap \
  --android.androidpacktype 3 \
  --ignoreWarnings true
```

3. 也可在 HBuilderX 图形界面 **发行 → 原生 App-云打包**：平台勾选 Android，证书选择云端证书 / 自有证书，打包类型正式版，提交后等待云端完成并下载 APK。
4. 安装验收：先卸载旧版（签名不同）；打开后首页为原生 UniApp 页面、能拉取线上 HTTPS 接口、无 `127.0.0.1:41485/index.html`、断网显示缓存、无缓存显示示例数据；首页显示「校园榜单」并可进入榜单列表 / 详情；店铺详情页可投票 / 取消投票、提交评价、分页加载评价、查看店家回复；设置页显示 `v0.4.0` 与线上 HTTPS 接口地址。详见 `docs/cloud-build-v0.2.0-test.md` 与 v0.4.0 部署记录。
5. 结果：HBuilderX 需先 `xvfb-run -a /opt/HBuilderX/cli open` 启动，云端证书打包成功，产物 `release/campus-food-map-v0.4.0.apk`（36 MB，SHA-256 `136a475d0322b46a7daeede4f566c7f5227579ba6974af85c42779327716d375`），核对记录见 [`docs/deploy-status-v0.4.0.md`](./deploy-status-v0.4.0.md)。

---

## 十三、v0.5.0 升级部署（从 v0.4 到 v0.5）

> 线上地址沿用：后端 Railway `https://campus-food-map-api-production.up.railway.app`、管理后台 `https://campus-food-map-admin.pages.dev`、H5 `https://campus-food-map-h5.pages.dev`、数据库 Supabase。顺序不可颠倒：**先迁移数据库，再部署后端，最后部署两个前端并做线上测试，全部通过后再云打包 APK**。
>
> v0.5.0 变更点：用户端上传店铺（`shops.source` / `shops.submitter_device_id`）、首页分类栏横向滑动断层修复、首页榜单入口横向滑动卡片。

### 1. 数据库正式迁移（Supabase）

```bash
# Supabase Dashboard → SQL Editor → New query → 粘贴执行
# 文件：server/sql/migrations/20261228_v0_5_0_user_submit_shops.sql
```

- 迁移只做增量变更：`shops` 新增 `source`（默认 `admin`，`CHECK (source IN ('admin','user'))`）与 `submitter_device_id`，并新增 3 个索引；既有店铺自动归为 `admin`，不修改任何既有数据。
- 执行后核对：`SELECT column_name FROM information_schema.columns WHERE table_name='shops' AND column_name IN ('source','submitter_device_id');` 应返回 2 行；`SELECT source, count(*) FROM shops GROUP BY source;` 应全部为 `admin`（迁移前的既有店铺）。
- 可重复执行（连续两次验证幂等）。

### 2. 重新部署后端（Railway）

```bash
cd server
npm run build
railway up --service campus-food-map-api --detach
curl -s https://campus-food-map-api-production.up.railway.app/health   # version 应为 "0.5.0"
```

- 无新增必填环境变量；`synchronize` 仍固定为 `false`。
- 新增公开接口冒烟：

```bash
B=https://campus-food-map-api-production.up.railway.app
curl -s -X POST $B/api/shops -H 'Content-Type: application/json' \
  -d '{"deviceId":"deploy_check_0001","name":"部署校验店","categoryId":1,"location":"校验位置"}'
curl -s "$B/api/shops/my-submissions?deviceId=deploy_check_0001"
curl -s -o /dev/null -w "%{http_code}\n" "$B/api/upload/public"   # 无文件 → 400
```

### 3. 重新部署管理后台与 H5（Cloudflare Pages）

```bash
cd admin
VITE_API_BASE_URL=https://campus-food-map-api-production.up.railway.app/api npm run build
cd ../app
npm run build:h5

wrangler pages deploy ../admin/dist --project-name campus-food-map-admin --branch main --commit-dirty=true
wrangler pages deploy dist/build/h5 --project-name campus-food-map-h5 --branch main --commit-dirty=true
```

- 产物校验：`grep -rl "campus-food-map-api-production.up.railway.app" admin/dist/assets | head -1`；H5 产物不得出现 `127.0.0.1` / `localhost` / `41485` / `web-view`。

### 4. 线上测试（全部通过后再打包 APK）

| 类别 | 检查要点 |
|---|---|
| 线上接口 | 用户提交成功且 `status=pending`、`source=user`；缺字段 / 多余字段 / 非法 `deviceId` → 400；频率限制 → 429；`pending` 不出现在公开列表与详情（404）；`rejected` 不出现在公开接口；驳回原因通过「我的提交记录」返回；管理员通过后进入公开列表；编辑后回到 `pending`；下架后隐藏；榜单不能添加 `pending` 店铺；管理端 `source` 筛选与待审核用户提交优先；公开上传图片成功 |
| 线上管理后台 UI | 店铺列表来源列与来源筛选；审核页来源列与用户提交优先；详情面板来源与脱敏设备；下架 / 删除二次确认；1440 宽无横向溢出 |
| 线上 H5 UI | 分类栏横向滑动与选中项独立胶囊背景；「共 X 家」联动；左右两端文字不裁切；榜单横向滑动与进入详情；上传店铺提交与待审核记录；断网回退缓存 |
| 数据清理 | 测试创建的用户提交店铺与榜单在测试结束后删除，保留线上既有已上架店铺与榜单 |

完整命令与逐项输出记录见 [`docs/deploy-status-v0.5.0.md`](./deploy-status-v0.5.0.md)。

### 5. Android APK 云打包

```bash
export LD_LIBRARY_PATH=/opt/HBuilderX
xvfb-run -a /opt/HBuilderX/cli open          # 无界面环境需先启动 HBuilderX
xvfb-run -a /opt/HBuilderX/cli pack \
  --project /workspace/campus-food-map/app \
  --platform android \
  --android.packagename com.campus.foodmap \
  --android.androidpacktype 3 \
  --ignoreWarnings true
```

- 打包前确认 `app/src/manifest.json`：`versionName v0.5.0`、`versionCode 500`、仅 `INTERNET` 权限、`usesCleartextTraffic: false`；`app/.env.production` 为线上 HTTPS 地址。
