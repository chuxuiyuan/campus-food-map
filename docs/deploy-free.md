# 校园美食地图 · 免费云部署手册（deploy-free）

> **当前线上实际部署说明（2026-12-28 更新）**：v0.2.0-test 已上线并通过 20 项线上测试。由于 Render 创建 Web Service 强制要求绑定信用卡（`402 Payment information is required`），后端已改用**无需绑卡的 Railway 免费实例**（新加坡 `asia-southeast1`），其余仍为 Supabase + Cloudflare Pages。实际线上地址：管理后台 <https://campus-food-map-admin.pages.dev>、H5 <https://campus-food-map-h5.pages.dev>、后端 <https://campus-food-map-api-production.up.railway.app>。Railway 部署、环境变量与测试结果见 [`docs/deploy-status-v0.2.0-test.md`](deploy-status-v0.2.0-test.md)；本手册保留为 Render 方案参考（`render.yaml` 仍可作为备用蓝图）。

> 版本：v0.2.0-test（versionCode 200；已包含 v0.2.1 修复）
> 项目：校园美食地图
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
2. 新增店铺 → 保存（默认 `pending`，可在弹窗内切换 `published`）→ 在 Render 的 `/api/shops` 中能查到已上架店铺。
3. 编辑店铺 → 修改名称/价格/推荐菜 → 保存。
4. 新增图片：在「封面图片」直接粘贴 HTTPS 外链 URL 保存；或测试上传（≤5MB，jpg/jpeg/png/webp）。
5. 上架 / 下架切换：下架后 `/api/shops` 不再返回该店铺；待审核店铺同样不返回。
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
5. 设置页 →「设置接口地址」显示当前线上 HTTPS 接口地址；可查看版本 `v0.2.0-test`。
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
   - `versionName` 为 `v0.2.0-test`，`versionCode` 为 `200`；
   - `appid` 已配置真实值 `__UNI__EE3DA10`；更换 DCloud 账号时需在 HBuilderX 中重新获取 AppID 后再云打包。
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
- [ ] 分类管理正常；有店铺的分类无法删除
- [ ] 封面支持 HTTPS 外链；上传图片功能正常（注意 Render 免费磁盘重启后上传文件会丢失）
- [ ] 刷新页面不出现 404（`_redirects` 已部署，hash 路由正常）

### H5 用户端（Cloudflare Pages）

- [ ] 独立 Pages 项目：Root=`app`，Build=`npm run build:h5`，Output=`dist/build/h5`，环境变量 `VITE_API_BASE_URL` 指向 Render `/api`
- [ ] 店铺列表、分类筛选、关键词搜索、店铺详情正常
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
| 首次请求很慢 / 502 | Render 免费实例休眠唤醒需要时间，等待后重试；`curl --max-time 90` 验证 |
