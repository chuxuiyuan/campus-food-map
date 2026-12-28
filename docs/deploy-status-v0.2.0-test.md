# 校园食集（Campus Eats） v0.2.0-test · 部署与打包执行记录

> 首次执行：2026-12-28 02:40（UTC+8）｜最近更新：2026-12-28 04:15（UTC+8）
> 结论：**线上部署与 20 项线上测试已全部通过**（接口 17/17、管理后台 7/7、H5 14/14）。后端原定 Render 因所有服务类型/区域均要求绑定信用卡（`402 Payment information is required`），在用户明确「不想绑卡」后改用 **Railway 免费实例（新加坡 `asia-southeast1`）**，其余仍为 Supabase + Cloudflare Pages。数据库当前仍使用 Supabase `eu-west-1` 项目；新加坡新项目因当前 Access Token 无建项目权限（403）尚未创建，待用户在 Dashboard 手动创建后切换。真实 AppID 已配置为 `__UNI__EE3DA10`；**APK 云打包尚未执行**，当前仅缺 DCloud 账号在 HBuilderX 中的登录；「线上测试全部通过」这一前置条件已满足。

## 一、线上地址与云端资源

| 项目 | 地址 / 标识 | 状态 |
|---|---|---|
| 公开代码仓库 | <https://github.com/chuxuiyuan/campus-food-map>（`main` 分支） | 已推送 |
| 后端 API（Railway） | <https://campus-food-map-api-production.up.railway.app>（接口前缀 `/api`，健康检查 `/health`） | 运行中，`200` |
| 管理后台（Cloudflare Pages） | <https://campus-food-map-admin.pages.dev> | 在线 |
| 用户端 H5（Cloudflare Pages） | <https://campus-food-map-h5.pages.dev> | 在线 |
| Supabase 数据库（当前） | 项目 `ewuemofxypdocauxgusx`，`eu-west-1`，PostgreSQL 17.12，`ACTIVE_HEALTHY` | 已完成建表、示例数据、RLS 加固 |
| Railway 项目 | `campus-food-map-api`（project `0195bdee-aa45-413d-9c4b-045642b019b1`） | 免费/trial 计划，无绑卡 |
| Railway 服务 / 环境 | service `ca9d5d9c-53f5-4a2c-b6b5-a5dd1a0cfda3`，environment `production` | 当前部署 `0e1e855f`，`SUCCESS` |
| Railway 区域 | `asia-southeast1`（新加坡，`multiRegionConfig` 单副本） | `/health` 已验证 |
| 最近页面部署 | admin：`https://5c864076.campus-food-map-admin.pages.dev`；h5：`https://0d60ce53.campus-food-map-h5.pages.dev` | 生产构建已写入 Railway 接口 |

- 管理后台与 H5 均以 `VITE_API_BASE_URL=https://campus-food-map-api-production.up.railway.app/api`（即仓库内 `app/.env.production` 与构建环境变量）构建，`_redirects` 已生效。
- Railway 环境变量（仅列名称，值不入库）：`PORT=3000`、`NODE_ENV=production`、`DATABASE_URL`、`JWT_SECRET`、`JWT_EXPIRES_IN=7d`、`CORS_ORIGIN`（两个 `*.pages.dev` 域名）、`ADMIN_USERNAME=admin`、`ADMIN_PASSWORD`、`UPLOAD_DIR=uploads`、`MAX_FILE_SIZE=5242880`、`SWAGGER_ENABLED=false`、`PUBLIC_BASE_URL=https://campus-food-map-api-production.up.railway.app`。
- Railway 当前由 CLI 从 `server/` 目录上传源码构建（`railway up --service campus-food-map-api --detach`），未绑定 GitHub 自动部署；`node dist/main.js` 由平台启动，监听 `0.0.0.0` 与 `PORT`。后续更新后端代码后需在 `server/` 目录重新执行 `railway up`。
- 免费/trial 限制：无需信用卡；每月包含约 $5 资源额度，新账号有一次性试用额度；**无持久卷**，本地上传图片在重新部署/实例重建后会丢失（测试阶段建议用外链，后续接 Supabase Storage）；免费实例可能有冷启动或闲置休眠，实测首次请求/首屏同步偶尔需要 2 秒以上。

## 二、20 项线上测试结果（全部通过）

测试对象为上述线上地址，使用无头 Chromium 进行真实浏览器操作；测试新增的店铺（id=13/14）与分类（id=18）均已清理，复查公开接口为 **8 家已上架店铺、8 个分类**。测试脚本与会话凭据仅保存在本地临时目录，未提交仓库。

### 1. 接口、权限、安全（对应原始清单 1–11）：17/17 通过

| # | 测试项 | 结果与证据 |
|---|---|---|
| 1 | `/health` 正常 | `200`，`{"status":"ok","service":"campus-food-map-server","version":"0.2.0-test"}` |
| 2 | `/api/shops` 统一响应且只返回已上架 | `200`，`code=0`，含 `list/total/page/pageSize/totalPages`，仅 8 家 `published` |
| 3 | `/api/categories` 返回分类 | `200`，`code=0`，8 个分类 |
| 4 | 管理员登录成功 | `POST /api/auth/login` 200，返回 `token` |
| 5 | 未登录访问管理接口 | `GET /api/admin/shops` 401 统一响应 |
| 6 | 新增分类 | 成功，生成 id=18（测试后清理） |
| 7 | 新增店铺 | 成功，生成 id=13（测试后清理） |
| 8 | 已上架店铺公开可见 | 新增 `published` 后 `/api/shops` 可查 |
| 9 | 编辑店铺同步公开接口 | 编辑后公开列表/详情字段同步更新 |
| 10 | 下架店铺不出现在公开接口 | 下架后公开列表计数为 0、详情 404；测试后已清理 |
| 11 | 图片上传 | 上传成功，返回的 `/uploads/...` 绝对地址可公开访问（`PUBLIC_BASE_URL` 为 Railway 域名） |
| 附加 | CORS 白名单 | 允许 `https://campus-food-map-admin.pages.dev`、`https://campus-food-map-h5.pages.dev`；非白名单来源被拒 |
| 附加 | 信息泄漏检查 | 响应体不含数据库地址、数据库密码、管理员密码、`JWT_SECRET`、`password_hash` |
| 附加 | 生产关闭文档 | `GET /api/docs` 返回 404 |

### 2. 管理后台 UI（对应 12、13、18 管理后台部分）：7/7 通过

线上页面 `https://campus-food-map-admin.pages.dev`（Chromium 1440×950）：

- 登录页可访问并自动跳转 `#/login`；使用管理员账号登录成功进入 `#/dashboard`。
- 店铺列表加载线上数据。
- 通过界面新增店铺成功，随后公开接口可立即查到该 `published` 店铺。
- 列表搜索可找到新增店铺（测试店铺 id=14 已通过接口清理，`200`）。
- 正常流程浏览器控制台无 `console error`、无 `pageerror`、无失败请求。

### 3. 用户端 H5 UI（对应 14–20）：14/14 通过

线上页面 `https://campus-food-map-h5.pages.dev/`（Chromium 390×844，移动端触摸模式）：

| # | 测试项 | 结果与证据 |
|---|---|---|
| 14 | H5 显示店铺（线上数据） | 8 张 `.shop-card`，含「一食堂黄焖鸡」，来源提示「线上数据 · 同步于 …」 |
| 15 | 分类筛选 / 关键词搜索 | 点「面食」仅剩「二食堂兰州拉面」（共 1 家）；搜「豆浆」仅剩「宿舍区早阳豆浆」 |
| 16 | 店铺详情 | 进入 `#/pages/detail/detail?id=1`，显示「推荐菜」「黄焖鸡」；收藏按钮切换「已收藏」，刷新后保留 |
| 17 | 断网显示缓存 | 拦截 `/api/**` 后刷新：仍 8 家，提示「离线缓存」 |
| 17b | 无缓存断网显示示例 | 清空 `localStorage` 并拦截接口后刷新：10 家，提示「内置示例数据」 |
| 恢复联网 | 清空缓存后恢复接口 | 重载后先显示 10 家示例，异步同步完成后变为 8 家、`meta.source=api`、提示「线上数据 · 同步于 …」 |
| 18 | 浏览器控制台检查 | 正常阶段 `console=[]`、`pageerror=[]`，无 Railway/`/api/` 失败请求 |
| 19 | DOM 无 `127.0.0.1` / `localhost` / `41485` | 页面 HTML 检查均不存在 |
| 20 | DOM 无 `<web-view>` | `web-view=0`、`iframe=0` |

> 排障说明：首次在迁移新加坡后重跑 H5 时，「恢复联网后回到线上数据」曾偶发失败（仍为 10 家）。用请求时序脚本复现确认：页面先渲染本地 10 家示例，约 1.6 秒后接口返回并更新为 8 家线上数据（`meta.source=api`），属**测试等待 1.8 秒不足**而非应用逻辑缺陷；脚本改为显式轮询等待（最长 30 秒）后稳定 14/14。正常阶段唯一被拦截的外部请求为 DCloud 统计 `tongji.dcloud.io` / `tongji-collector.dcloud.net.cn`，不属于项目接口错误。

## 三、部署方案调整与配置变更

### 1. Render → Railway

- Render API Key 有效、工作区 `My Workspace` 下 0 个服务；通过 `POST /v1/services` 创建 Web Service 时，所有服务类型/区域均返回 `402 Payment information is required`，即 Render 要求先绑定信用卡。
- 用户明确「不想绑卡」后改用 Railway（GitHub OAuth 登录，免费/trial 计划无需绑卡）。通过 CLI 创建 project/service、设置环境变量、上传 `server/` 源码部署，并将实例从默认 `ams` 切到 `asia-southeast1`。
- 仓库内 `render.yaml` 保留作 Render 备用蓝图（如后续愿意绑卡可切换），当前线上不依赖 Render。

### 2. 仓库与构建相关变更

| 文件 | 变更 |
|---|---|
| `server/src/database/data-source.ts` | 新增 `normalizeDatabaseUrl()`：`pg` 8.23 将 `sslmode=require/prefer/verify-ca` 按 `verify-full` 校验会拒绝 Supabase pooler 自签证书链；统一改为 `sslmode=no-verify` 并配合 `ssl.rejectUnauthorized=false`，`?sslmode=require` 连接串可直接使用 |
| `server/sql/schema.sql` | 末尾追加可重复执行的 Supabase RLS 加固块：6 张表启用 RLS、撤销 `anon`/`authenticated` 全部表与序列权限；本地无这两个角色时自动跳过 |
| `app/.env.production` | 正式接口改为 `https://campus-food-map-api-production.up.railway.app/api`（HTTPS，生产构建校验拒绝回环地址与 41485） |
| `app/.env.example`、`admin/.env.example`、`server/.env.example` | 生产示例由 Render 占位改为 Railway / 线上 HTTPS 通用示例 |
| `.gitignore` | 增加 `.wrangler/` 本地缓存目录 |
| `docs/deploy-status-v0.2.0-test.md` | 本记录 |
| `docs/deploy-free.md`、`docs/cloud-build-v0.2.0-test.md`、`docs/deploy.md`、`docs/api.md`、`README.md` | 同步说明当前实际使用 Railway，并更新真实线上地址、测试结果与 APK 剩余阻塞 |

### 3. 安全与数据库

- Supabase 当前项目 6 张表：`admins`、`categories`、`shops`、`dishes`、`rankings`、`ranking_items`；RLS 已启用，`anon`/`authenticated` 表权限已撤销；后端使用 `postgres` 角色（`rolbypassrls=true`）不受影响。
- 管理员由首次生产启动按环境变量自动创建，`password_hash` 为 bcrypt（`$2b$10$`，长度 60），密码/密钥未写入仓库或文档。
- `synchronize=false`、Swagger 生产关闭、CORS 白名单、限流与 JWT 守卫均在线生效。
- 数据库备份/恢复：`pg_dump "$DATABASE_URL" -Fc -f campus-food-map-$(date +%F).dump`；恢复：`pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" campus-food-map-YYYY-MM-DD.dump`。管理后台「数据与备份」还可导出/导入 JSON。

### 4. 静态检查（构建产物）

- `admin/dist`：`127.0.0.1`、`41485`、`<web-view>` 均 0；`localhost` 仅 2 处为 Axios 内部 URL 解析代码，不是接口地址。
- `app/dist/build/h5`：`127.0.0.1`、`localhost`、`41485` 均 0；`web-view` 仅 1 处为 uni-app 运行时组件名清单，页面无 `<web-view>`；站点 200、标题正确、`_redirects` 生效。
- 线上 HTML 无本地调试地址；H5 设置页输入框 `placeholder` 仍是通用示例 `https://your-backend.onrender.com/api`（仅提示文案，不是实际请求地址；实际接口为 Railway HTTPS）。

## 四、尚未完成与下一步

| 事项 | 当前状态 | 需要的操作 |
|---|---|---|
| **APK 云打包** | 未执行；仅缺 DCloud 登录 | 真实 AppID 已配置为 `__UNI__EE3DA10`，HBuilderX 5.39 已安装并导入 `app/`，但 `cli user info` 为空、`cli pack` 返回 `user not login`；需提供 DCloud 账号密码（或扫码/短信验证）完成登录。版本 `0.2.0` / `v0.2.0-test`（`versionCode 200`），Android、公共测试证书、**原生 App 云打包**（禁止网页打包）；`pages.json` 第一页为 `pages/index/index`，权限仅 `INTERNET`，`usesCleartextTraffic=false`，接口为 Railway HTTPS。打包后用真实 Android 设备卸载旧版再安装，测试登录/列表/详情/分类/收藏/断网缓存，并确认无 `127.0.0.1/index.html` 或 `ERR_HTTP_RESPONSE_CODE_FAILURE` |
| **Supabase 新加坡项目** | 未创建；当前仍为 `eu-west-1` | 当前 Access Token 调 `GET /v1/projects` 仅能看到旧项目，`POST /v1/projects` 返回 403（缺建项目权限）。需在 Dashboard 手动新建：Project name `campus-food-map`，Database Password（会话内已生成，未入库），Region `Southeast Asia (Singapore)` / `ap-southeast-1`，Plan `Free`；创建后执行 `server/sql/schema.sql` → `seed-demo.sql` → `schema.sql`，更新 Railway `DATABASE_URL` 为新项目 Session pooler（`aws-1-ap-southeast-1.pooler.supabase.com:5432`，`?sslmode=require`）并重部署，再用生产模式验证登录与接口；确认无误后再决定删除旧 `eu-west-1` 项目 |
| 图片持久化 | 本地磁盘（Railway 无持久卷） | 重新部署会丢失已上传图片；正式阶段接 Supabase Storage |
| 榜单功能 | 仅建表 `rankings` / `ranking_items` | v0.3 开发，当前无榜单页面 |
| 凭据安全收尾 | 会话内曾提供 Supabase/Railway/Cloudflare/Render/GitHub 凭据及数据库/管理员密码 | 部署验收后建议**轮换**上述密钥与密码；删除临时 GitHub PAT 与 Railway tokens；GitHub 账号（`chuxuiyuan`）按要求尽快开启 2FA 并修改密码 |

### 交付状态（对应原始「六、交付内容」）

1. **Supabase 建表结果**：已完成（当前 `eu-west-1` 项目，6 表、8 分类、10 店铺示例数据、RLS 加固）；新加坡迁移待创建。
2. **后端地址**：<https://campus-food-map-api-production.up.railway.app>（Railway 替代 Render）。
3. **管理后台地址**：<https://campus-food-map-admin.pages.dev>。
4. **H5 地址**：<https://campus-food-map-h5.pages.dev>。
5. **每个接口测试结果**：接口 17/17 通过，逐项见第二节。
6. **管理后台测试结果**：7/7 通过。
7. **H5 测试结果**：14/14 通过。
8. **线上错误信息**：正常流程无接口/脚本错误；仅 DCloud 统计请求在无头测试中被拦截。
9. **APK 下载地址**：尚未产出（AppID 已配置 `__UNI__EE3DA10`，仅缺 DCloud 登录）。
10. **APK 安装测试结果**：未执行（依赖第 9 项）。
11. **web-view / 127.0.0.1 / localhost / 41485**：页面与源码均无违规使用；构建产物仅运行时/依赖内部字面量，详见第二节与第三节「4. 静态检查（构建产物）」。`app/src/pages/settings/settings.vue` 输入框占位文案仍为示例域名（非实际请求地址）。
12. **当前版本**：`v0.2.0-test`（`versionCode 200`，AppID `__UNI__EE3DA10`）。
13. **尚未完成的功能**：APK 云打包与真机验收、Supabase 新加坡迁移、图片持久化（Supabase Storage）、榜单页面（v0.3）。
14. **下一项任务**：提供 DCloud 登录完成 APK 原生云打包与真机安装测试；随后完成新加坡 Supabase 迁移与图片存储。
