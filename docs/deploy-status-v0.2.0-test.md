# 校园美食地图 v0.2.0-test · 部署与打包执行记录

> 执行时间：2026-12-28 02:40（UTC+8）
> 结论：**本地构建、本地接口、管理后台、H5、生产模式与建表 SQL 全部验证通过；云端部署（Supabase / Render / Cloudflare Pages）与 APK 云打包未执行**——当前执行环境没有任何平台账号凭据，无法创建项目或提交打包任务。按「任意一项失败先修复、不继续打包」的要求，已停在 APK 之前，未虚构任何线上地址或 APK 下载地址。

## 一、本轮新增的部署产物

| 文件 | 作用 |
|---|---|
| `server/sql/schema.sql` | 正式建表 SQL：`admins` / `categories` / `shops` / `dishes` / `rankings` / `ranking_items`，含主键、外键、唯一约束、CHECK、索引、`updated_at` 触发器；可重复执行；**不写管理员密码** |
| `server/sql/seed-demo.sql` | 8 个测试分类 + 10 家示例店铺（8 published / 1 pending / 1 offline）+ 21 条菜品；可重复执行；不写管理员 |
| `render.yaml` | Render Blueprint：`server/` 根目录、Node、`/health` 健康检查、免费计划与全部环境变量占位 |
| `docs/deploy-status-v0.2.0-test.md` | 本记录 |

## 二、本地验证结果

### 1. Supabase 建表 SQL（本地 PostgreSQL 16 模拟）

在全新库 `campus_food_sqlcheck` 上执行 `schema.sql` → `seed-demo.sql` → 再次执行两者：

- 6 张表：`admins`、`categories`、`shops`、`dishes`、`rankings`、`ranking_items`。
- 约束 18 个：主键、`shops.category_id → categories.id (RESTRICT)`、`dishes.shop_id → shops.id (CASCADE)`、`ranking_items` 两个外键、`uq_ranking_shop`、`admins.username` / `categories.name` 唯一、状态/价格/评分 CHECK。
- 索引 11 个（含 `idx_shops_status_category`、`idx_shops_created_at`）。
- 数据：8 分类、10 店铺（8 published / 1 pending / 1 offline）、21 菜品、0 管理员。
- 二次执行无报错、无重复数据（幂等）。

随后以**生产模式**（`NODE_ENV=production`、`DATABASE_URL` 指向该库、`SWAGGER_ENABLED=false`、`CORS_ORIGIN` 两个示例域名）启动 NestJS：

| 检查 | 结果 |
|---|---|
| `GET /health` | 200 `{status:"ok","version":"0.2.0-test",...}` |
| `GET /api/shops` | 200，`code=0`，8 家，全部 `published` |
| `GET /api/categories` | 200，`code=0`，8 个分类 |
| 未登录 `GET /api/admin/shops` | 401 统一响应 |
| `POST /api/auth/login`（首次启动自动建管理员） | 200；数据库 `admins` 中 `password_hash` 以 `$2b$10$` 开头、长度 60，不等于明文 |
| `GET /api/admin/dashboard` | 200，总数 10 / 已上架 8 / 待审核 1 / 已下架 1 / 分类 8 |
| `GET /api/docs`（生产关闭 Swagger） | 404 统一响应 |
| CORS 白名单 | 允许 `https://admin.example.com`、`https://h5.example.com`；拒绝 `https://evil.example.com` |
| `POST /api/upload` | 200，返回 `https://api.example.com/uploads/202612/<uuid>.png`，`maxSize=5242880` |

### 2. 后端接口回归与安全

- `npm run test:e2e`（`server/scripts/smoke-test.py`）：**82/82 通过**。
- 本轮接口与安全验收脚本：**30/30 通过**（健康检查、公开只读、401、登录、分类/店铺新增、公开可见性、下架隐藏、编辑、上传、SQL 注入字形查询、非法排序 400、数据概览）。
- 管理接口未登录全部 401；无效 Token 401；响应与日志不含 `password_hash`、密钥或数据库地址；`synchronize` 固定为 `false`；`data-source.ts` 无硬编码密码。

### 3. 管理后台（Chromium 1440×950）

`npm run build` 通过并生成 `_redirects`（`/*    /index.html   200`）。浏览器端到端 **22/22 通过**、无 console error / page error / 失败请求：

登录 → 数据概览（已上架 8、共 10、待审核 1、下架 1）→ 店铺列表 10 行 → 上传图片并回显 → 新增已上架店铺 → 公开接口立即可查 → 下架（二次确认）→ 公开接口与详情不可见 → 重新上架恢复 → 编辑并同步公开详情 → 删除先取消（保留）再确认 → 删除后公开接口移除 → 刷新保持登录与列表 → 修改密码页可访问 → 退出清除 Token 回登录页。

### 4. UniApp H5（Chromium 390×844，通过局域网地址访问）

通过局域网 IP 调用 `http://169.254.68.6:3000/api`，端到端 **15/15 通过**，页面无异常：

首页 8 家线上店铺 + 「线上数据」+ 请求 `/api/shops`、`/api/categories` + 缓存 8 家 → 分类「面食」仅剩兰州拉面 → 搜索「豆浆」仅剩早阳豆浆 → 详情（名称/推荐菜/收藏）→ 收藏写入本地 → 断网刷新显示「离线缓存 · 最后同步」并保留 8 家 → 清空缓存 + 断网显示 10 家「内置示例数据」不白屏 → DOM 无 `<web-view>` → 设置页显示 `v0.2.0-test` 与当前接口地址。

### 5. 构建与关键字扫描

| 构建 | 结果 |
|---|---|
| `cd server && npm run build` | 通过 |
| `cd admin && npm run build` | 通过，`dist/_redirects` 存在 |
| `cd app && npm run build:h5` | 通过，`dist/build/h5/_redirects` 存在 |
| `cd app && npm run build:app` | 通过，首页 `pages/index/index`，生成 `dist/build/app` |

| 路径 | web-view | 127.0.0.1 | localhost | 41485 | index.html |
|---|---:|---:|---:|---:|---:|
| `app/src` | 0 | 0 | 0 | 0 | 0 |
| `app/dist/build/app` | 3（运行时组件定义/样式） | 0 | 0 | 0 | 0 |
| `app/dist/build/h5` | 1（运行时组件名清单） | 0 | 0 | 0 | 1（`_redirects`） |
| `admin/src` | 0 | 0 | 0 | 0 | 0 |
| `admin/dist` | 0 | 0 | 2（Axios 内部 URL 解析） | 0 | 1（`_redirects`） |
| `server/src` | 0 | 3 | 7 | 0 | 0 |

- 业务代码与页面无 `<web-view>`；`app/src`、App 产物、H5 产物均无本地回环地址与 `41485`。
- `server/src` 中的 `localhost`/`127.0.0.1` 仅用于：开发环境 CORS 放行判断、生产环境拒绝本地 `PUBLIC_BASE_URL`、本地数据库 SSL 判断。
- App 产物内联接口为 HTTPS 占位 `https://your-backend.onrender.com/api`；`manifest.json` 版本 `v0.2.0-test` / `versionCode 200`，权限仅 `INTERNET`，`usesCleartextTraffic=false`，`pages.json` 第一页 `pages/index/index`。

## 三、云端执行状态与阻塞原因

| 步骤 | 状态 | 阻塞证据 / 缺少的凭据 |
|---|---|---|
| 1. Supabase 建表 | 未执行（SQL 已本地验证） | 无 Supabase 账号 / 访问令牌；`GET https://api.supabase.com/v1/projects` 返回 401 `No access token provided` |
| 2. GitHub 上传 | 未执行（已初始化本地仓库并可推送） | `gh auth status` 未登录；无 `GH_TOKEN`、无 SSH 密钥、无远程仓库 |
| 3. Render 部署 | 未执行（Blueprint 已就绪） | `GET https://api.render.com/v1/services` 返回 401 `Unauthorized` |
| 4. Cloudflare Pages（管理后台） | 未执行（构建产物与 `_redirects` 已就绪） | 无 `CLOUDFLARE_API_TOKEN`；API 返回 403 `Missing X-Auth-Email / X-Auth-Key` |
| 5. Cloudflare Pages（H5） | 未执行（同上） | 同上 |
| 6. 线上接口与页面测试 | 未执行 | 依赖 1–5 的线上地址 |
| 7. APK 云打包 | **未执行（按规则停止）** | 线上测试未完成；另无 DCloud 登录、AppID 仍为占位 `__UNI__000000` |

需要提供的最小凭据集合：`GH_TOKEN`（或 `gh auth login`）、`SUPABASE_ACCESS_TOKEN`（或直接在 Dashboard 执行 SQL）、`RENDER_API_KEY`（或 Dashboard 创建 Blueprint）、`CLOUDFLARE_API_TOKEN` + Account ID、DCloud 账号（用于获取 AppID 与云打包）。凭据只需注入环境变量，不要写入仓库。

## 四、补齐凭据后的执行顺序

### 1. GitHub

```bash
cd /workspace/campus-food-map
gh auth login                      # 或 export GH_TOKEN=...
gh repo create campus-food-map --private --source . --remote origin --push
```

### 2. Supabase

1. 新建 Free 项目，保存数据库密码。
2. SQL Editor 依次执行仓库内 `server/sql/schema.sql`、`server/sql/seed-demo.sql`（均不含管理员）。
3. 复制连接串作为 `DATABASE_URL`（Render 推荐 **Session pooler 5432**，`?sslmode=require`；密码特殊字符需 URL 编码）。
4. 连接池：后端默认 `DB_POOL_MAX=5`（`extra.max`），长驻 Render 实例用 Session pooler 即可；Transaction pooler 6543 不适合迁移；Supabase Free 连接数有限，勿调大池上限。
5. 备份/恢复：
   ```bash
   pg_dump "$DATABASE_URL" -Fc -f campus-food-map-$(date +%F).dump    # 备份
   pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" campus-food-map-YYYY-MM-DD.dump   # 恢复
   ```
   另可在管理后台「数据与备份」导出/导入 JSON。

### 3. Render

- 推荐 Blueprint：Render Dashboard → New → Blueprint → 选择仓库（使用根目录 `render.yaml`）。
- 或手动创建 Web Service：Root Directory `server`、Build `npm install --include=dev && npm run build`、Start `node dist/main.js`、Health Check Path `/health`。
- 环境变量按 `render.yaml` 配置；`DATABASE_URL`、`ADMIN_PASSWORD`、`CORS_ORIGIN` 在控制台填写，`JWT_SECRET` 用 `generateValue` 或 `openssl rand -hex 32`。
- 服务监听 `0.0.0.0` 与平台注入的 `PORT`；部署完成后记录 `https://<service>.onrender.com`，先测 `/health`、`/api/shops`、`/api/categories`、登录与 401。
- **免费实例**：15 分钟无访问会休眠，冷启动约 30–60 秒；磁盘临时，重启会丢失本地上传图片（测试阶段建议使用外链图片，后续切 Supabase Storage）。

### 4. Cloudflare Pages

管理后台：Root `admin`、Build `npm run build`、Output `dist`、环境变量 `VITE_API_BASE_URL=https://<render域名>/api`；`_redirects` 已随构建输出。

H5：Root `app`、Build `npm run build:h5`、Output `dist/build/h5`、环境变量 `VITE_API_BASE_URL=https://<render域名>/api`（或替换 `app/.env.production`）；`_redirects` 已随构建输出。

部署后将两个 `*.pages.dev` 域名写入 Render 的 `CORS_ORIGIN` 并重新部署，再执行 20 项线上测试。

### 5. APK 云打包（线上测试全部通过后）

```bash
cd /workspace/campus-food-map/app
# 1) 将 app/.env.production 替换为真实 Render HTTPS 地址并重新构建验证
VITE_API_BASE_URL=https://<render域名>/api npm run build:h5
# 2) 在 HBuilderX 登录 DCloud、导入 app/、重新获取真实 AppID 替换 __UNI__000000
# 3) 发行 → 原生 App-云打包：Android / 公共测试证书 / 版本 0.2.0 / v0.2.0-test
#    或 CLI：cli pack --project /workspace/campus-food-map/app --platform android \
#             --android.packagename com.campus.foodmap --android.androidpacktype 1
```

安装前卸载旧版本；若出现 `127.0.0.1/index.html` 或 `ERR_HTTP_RESPONSE_CODE_FAILURE` 立即停止并核对 APK 来源。

## 五、尚未完成

1. 四个平台的线上部署与地址记录（缺凭据）。
2. 20 项线上接口 / 管理后台 / H5 测试。
3. APK 云打包、下载地址与真机安装测试（缺 DCloud 登录、真实 AppID、线上 HTTPS 域名，且线上测试未通过）。
4. 生产图片持久化仍为本地磁盘（Render 免费实例临时磁盘），待接 Supabase Storage。
5. `rankings` / `ranking_items` 仅建表，v0.3 开发。
