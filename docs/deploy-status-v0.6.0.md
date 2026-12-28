# 校园食集（Campus Eats） · v0.6.0 交付与测试记录（Supabase Auth 云端账号系统）

> 日期：2026-12-28　|　当前版本：**v0.6.0**（任务书末尾「当前版本 v0.3.0」为旧模板残留，仓库基线自 v0.5.0 升级为 v0.6.0）
> 方案：**方案 A —— 用户与管理员统一使用 Supabase Auth，管理员角色保存在 `profiles.role`，NestJS 校验 Supabase JWT 并校验管理员角色**
> 环境：本地 PostgreSQL 16（`campus_food`）+ Node 24 + **真实 Supabase 项目**（ref `ewuemofxypdocauxgusx`，`https://ewuemofxypdocauxgusx.supabase.co`，region `eu-west-1`，状态 `ACTIVE_HEALTHY`）。该项目的公开表结构、RLS 策略与 `auth.users` 触发器已应用 v0.6.0 迁移并幂等复验；后端已使用真实 `SUPABASE_URL / SUPABASE_ANON_KEY` 通过 Supabase GoTrue 完成注册 / 登录 / 刷新 / 退出，JWT 为 ES256 并通过 JWKS 公钥校验；同时保留 `server/scripts/mock-supabase-auth.mjs` 供无网络本地开发使用。**生产环境已完成部署：Railway 后端 v0.6.0、Cloudflare Pages 管理后台与 H5 v0.6.0、DCloud 云端证书 Android APK v0.6.0。**

## 一、交付清单

| 交付物 | 位置 / 说明 |
| --- | --- |
| 数据库迁移 SQL | `server/sql/migrations/20261228_v0_6_0_supabase_auth_accounts.sql`（单事务、可重复执行；`profiles / shop_reviews / favorites`、`shops.submitted_by`、`shops.reviewed_by → profiles(id)`、索引、Supabase RLS 策略） |
| 完整建表 SQL | `server/sql/schema.sql`（同步为 v0.6.0，本地与 Supabase 均可重复执行） |
| 新增接口 | 账号：`POST /api/auth/register`、`POST /api/auth/login`、`POST /api/auth/refresh`、`POST /api/auth/logout`、`GET/PATCH /api/auth/profile`、`POST /api/auth/change-password`；收藏：`GET /api/favorites`、`PUT /api/favorites/sync`、`POST /api/favorites`、`DELETE /api/favorites/:shopId`；调整：`POST /api/shops`、`GET /api/shops/my-submissions` 改为需登录（按当前用户） |
| 登录 / 注册页面 | `app/src/pages/login/index.vue`、`app/src/pages/register/index.vue` |
| 个人中心 / 我的提交 | `app/src/pages/profile/index.vue`、`app/src/pages/my-submissions/index.vue`（另在设置页 / 导航增加账号入口与退出登录） |
| 收藏功能 | 后端 `server/src/favorites/**`；用户端 `app/src/api/favorites.js`、`app/src/utils/favorites.js`；保留本地缓存 `campus_food_favorites`，登录后云端同步，离线读缓存并标记 dirty |
| 管理后台 | `admin/src/views/Login.vue`（邮箱密码 + 管理员角色校验）、`admin/src/store/auth.js`、`admin/src/api/request.js`（refresh 自动续期）、`ShopReview.vue`（提交用户列）、`ShopDetailPanel.vue`（提交用户 / 审核人 / 审核历史）、`Password.vue`（Supabase Auth 改密）、退出登录撤销云端会话 |
| 权限说明 | 见下文第二节与 `docs/api.md` 第三 / 四节 |
| RLS 配置 | 见迁移 SQL / `schema.sql` 的 RLS 块与 `docs/database.md` 第六节；本地验证脚本 `server/scripts/rls-test.py` |
| 测试脚本 | `server/scripts/smoke-test.py`（`npm run test:e2e`，v0.6 流程 53 项断言）；`server/scripts/rls-test.py`（31 项 RLS 断言）；`server/scripts/mock-supabase-auth.mjs`（本地 Auth 测试桩） |
| 文档同步 | `README.md`、`AGENTS.md`、`docs/api.md`、`docs/database.md`、`docs/testing.md`、`docs/api-testing.md`、`docs/project-structure.md`、`docs/CHANGELOG.md`、`server/.env.example` |

## 二、权限说明（后端是唯一权威）

1. **游客**：仅可读取 `published` 且分类 `active` 的店铺、已发布榜单 / 条目、`active` 分类与 `published` 评价；`pending / rejected / offline` 在公开列表不可见、详情 404。
2. **普通用户（role=user）**：可注册登录（邮箱 + 密码，暂不支持手机号）；可提交店铺（固定 `pending / source=user / submitted_by=当前用户`，同一用户 10 分钟最多 5 次）；只能查看自己的提交与审核记录；只能读写自己的收藏；可修改自己的昵称 / 头像；不能访问任何 `/api/admin/**` 或管理上传接口（403）。
3. **管理员（role=admin / super_admin）**：不开放注册，角色仅由数据库 `profiles.role` 配置；管理后台使用同一 Supabase Auth 登录入口并校验角色；可审核店铺（approve / reject 必填原因 / offline / resubmit）、写入 `shop_reviews` 审核记录、查看提交用户、管理榜单 / 评价投票 / 分类 / 数据备份。
4. **前端隐藏按钮不替代后端校验**：`JwtAuthGuard` 全局校验 Supabase JWT（缺失 / 失效 / 伪造 → 401）；`RolesGuard` 对 `/admin/**` 默认要求 `admin / super_admin`（普通用户 → 403）；DTO 白名单拒绝 `status / source / submittedBy` 等越权字段；数据库 RLS 对 PostgREST 的 `anon / authenticated` 再次约束最小权限（普通用户无 `profiles.role` 列 UPDATE 权限，无法提权，无法写他人收藏或直接插入 published 店铺）。

## 三、测试结果（对照任务书 20 项）

| # | 测试项 | 方式 | 结果 |
| --- | --- | --- | --- |
| 1 | 游客浏览 | 接口 + H5 浏览器 | ✅ `GET /api/shops`、`/api/rankings` 200，仅 published；首页游客直接浏览 |
| 2 | 用户注册 | e2e + H5 注册页 | ✅ 返回 session + `role=user`；重复邮箱 409 |
| 3 | 用户登录 | e2e + H5 登录页（浏览器实测 `ui_user@campus.edu`） | ✅ 登录成功进入个人中心；错误密码 401 |
| 4 | 退出登录 | e2e + 管理后台 / 用户端代码路径 | ✅ `POST /api/auth/logout` 撤销云端会话，退出后 refreshToken 401；前端清理本地会话并保留收藏缓存 |
| 5 | 上传店铺 | e2e + H5 提交页（浏览器实测提交「UI验收店铺」） | ✅ 登录后提交成功，提示「提交成功，等待审核」，我的提交显示待审核 |
| 6 | 新店铺为 pending | e2e | ✅ 响应 `status=pending`、`source=user`，`submitted_by` 为当前用户 |
| 7 | pending 不显示 | e2e + 公开列表 / 详情 + RLS | ✅ 公开列表不含、公开详情 404；RLS 游客 / 普通用户看不到他人 pending |
| 8 | 管理员通过 | e2e + 管理后台 | ✅ `PATCH /api/admin/shops/:id/approve` 200，`reviewedBy / reviewedByName` 正确，`shop_reviews` 写入 approved |
| 9 | 通过后显示 | e2e | ✅ 公开详情 200、公开列表出现 |
| 10 | 驳回填写原因 | e2e + 管理后台 | ✅ 空原因 400；填写原因后 status=rejected、reviewNote 与 shop_reviews 记录一致 |
| 11 | 驳回后不显示 | e2e | ✅ 公开详情 404、公开列表不出现；我的提交显示驳回原因与审核记录 |
| 12 | 用户查看自己的提交 | e2e 两个用户对比 | ✅ 仅本人可见；第二个用户看不到；未登录 401 |
| 13 | 收藏同步 | e2e + H5 浏览器 | ✅ 收藏 / 合并同步 / 取消收藏通过；两个用户收藏隔离；收藏页显示「已与云端同步」 |
| 14 | 未登录不能提交 | e2e + H5 浏览器 | ✅ `POST /api/shops` 401；首页点击「上传店铺」弹窗提示登录并跳转登录页 |
| 15 | 普通用户不能访问管理接口 | e2e | ✅ 店铺管理 / 审核 / 榜单管理均 403；未登录 401 |
| 16 | 管理员可访问 | e2e + 管理后台浏览器 | ✅ 管理员登录后进入控制台，店铺审核页显示待审核店铺与提交用户「前端验收同学」 |
| 17 | 断网读取缓存 | H5 浏览器（停后端后重载） | ✅ 首页显示「9 家店铺在册 离线缓存 · 最后同步 12-28 04:01」，含上次线上缓存店铺，不白屏 |
| 18 | 检查 RLS | `python3 server/scripts/rls-test.py`（本地模拟 31 项）+ 真实 Supabase PostgREST 在线验证（30 项） | ✅ 本地 31 项断言通过；真实 Supabase 使用 anon key 与真实用户 / 管理员 access token 验证 30 项全部通过（游客只读 published 内容；普通用户仅本人 profile、不可改 role 提权、仅本人收藏与提交、不可直接插入 published 或写审核记录；管理员可读全部 profiles、审核店铺并管理自己的收藏）；临时测试数据已清理 |
| 19 | 检查 web-view | `grep -ri web-view app/src` 与产物扫描 | ✅ `app/src` 0 命中；`pages.json` 第一项保持 `pages/index/index`；H5 / App 运行时产物仅包含框架内置组件注册表的 `web-view` 字符串（H5 1 个文件、App 2 个文件），页面代码未使用 `<web-view>` |
| 20 | 检查 127.0.0.1 / localhost / 41485 | `app/src` 与 H5 / App 生产产物扫描 | ✅ `app/src` 0 命中；`app/dist/build/h5`、`app/dist/build/app` 0 命中；`app/.env.production` 为 HTTPS 线上地址（`https://campus-food-map-api-production.up.railway.app/api`）。说明：`server/src` 仅在开发代理 / 生产校验规则中出现（用于拒绝回环地址，不作为接口地址）；`admin/dist` 中 `localhost` 2 处为 URL 解析库内置字符串，非接口地址（本地产物默认走相对 `/api`） |

自动化命令与结果：

```text
cd server && npm run build                       # 通过
cd server && ADMIN_EMAIL=admin@campus.edu ADMIN_PASSWORD=****** python3 scripts/smoke-test.py
                                                 # 真实 Supabase Auth：53 项全部通过
cd server && python3 scripts/rls-test.py         # 本地模拟 31 项全部通过
真实 Supabase PostgREST + RLS 在线验证（临时脚本）  # 30 项全部通过（测试数据已清理）
cd admin && npm run build                        # 通过（dist/）
cd app && npm run build:h5                       # 通过（dist/build/h5/）
cd app && npm run build:app                      # 通过（dist/build/app/）
psql ... -f server/sql/migrations/20261228_v0_6_0_supabase_auth_accounts.sql  # 本地连续执行两次通过（幂等）
Supabase Management API database/query 执行迁移 SQL ×2   # 真实项目连续两次 HTTP 201（幂等）
psql ... -f server/sql/schema.sql（临时新库）     # 连续执行两次通过（幂等）
curl http://localhost:3000/health                # version = "0.6.0"；Swagger 版本 0.6.0
生产环境接口验收（Railway + Supabase 生产库）      # 16 项全部通过 + CORS 白名单通过（见第五节）
```

## 三（续）、生产环境线上验收（2026-12-28）

生产后端 `https://campus-food-map-api-production.up.railway.app` 已升级为 v0.6.0（`/health` 返回 `version: "0.6.0"`），并连接同一 Supabase 生产项目数据库。线上核心接口实测 **16 项全部通过**：

1. 管理员 `admin@campus.edu` 经真实 Supabase Auth 登录成功，`profiles.role = super_admin`；未登录访问 `/api/admin/shops` 返回 401；
2. 新用户注册成功且 `requiresEmailConfirmation=false`、`role=user`；获取个人资料、refreshToken 刷新、退出登录均成功；
3. 普通用户访问 `/api/admin/shops` 返回 403；
4. 登录用户提交店铺成功，状态固定为 `pending`、`source=user`、`submittedBy` 为当前用户；pending 公开详情 404；
5. `/api/shops/my-submissions` 可见自己的 pending 提交；
6. 管理员待审核列表可见提交用户，审核通过后状态为 `published`、`reviewedBy` 正确、审核历史写入 `approved`，公开详情 200；
7. 收藏、收藏同步、取消收藏均成功；管理员删除测试店铺成功；
8. 测试期间创建的 `prod_e2e_*` 账号、临时店铺与收藏均已清理，生产库仅保留正式数据与管理员账号。

CORS 白名单实测：`https://campus-food-map-h5.pages.dev` 与 `https://campus-food-map-admin.pages.dev` 均返回正确的 `Access-Control-Allow-Origin`，`OPTIONS` 预检通过，未知 Origin 不返回 `Access-Control-Allow-Origin`。

## 四、真实 Supabase 接入记录与上线完成情况

已完成（真实项目 `ewuemofxypdocauxgusx`）：

1. **迁移已执行**：通过 Supabase Management API 对真实项目连续执行 `20261228_v0_6_0_supabase_auth_accounts.sql` 两次（均成功，幂等）。核验结果：`public` 共 11 张表（新增 `profiles / shop_reviews / favorites`）；`shops` 已新增 `submitted_by / review_note / reviewed_at / reviewed_by`；外键 `fk_profiles_auth_user → auth.users`、`shops_reviewed_by_fkey`、`shops_submitted_by_fkey`；10 张业务表 `rowsecurity = true`；策略数合计 25 条（categories 2、dishes 2、favorites 3、profiles 3、ranking_items 2、rankings 2、reviews 2、shop_reviews 2、shops 4、votes 1）；`auth.users` 触发器 `on_auth_user_created` 存在。
2. **Auth 配置**：`external_email_enabled = true`、`disable_signup = false`；注册后立即登录已通过 `PATCH /v1/projects/{ref}/config/auth` 设置 `mailer_autoconfirm = true`（关闭 Confirm email，当前注册接口返回 `requiresEmailConfirmation=false`）。
3. **后端环境变量**：本机 `server/.env`（已 gitignore）已配置 `SUPABASE_URL=https://ewuemofxypdocauxgusx.supabase.co`、真实 `SUPABASE_ANON_KEY`（legacy anon JWT），`SUPABASE_JWT_SECRET` 留空（项目使用新版非对称 JWT，后端自动拉取 JWKS 公钥，alg=ES256），`SUPABASE_JWT_AUD=authenticated`。真实注册 / 登录 / 刷新 / 退出 / profile / 改昵称 / 完整提交审核收藏流程均已通过；期间修复真实 GoTrue 退出后刷新返回 `refresh_token_not_found (400)` 的错误码映射，现统一返回 401（`server/src/auth/supabase-auth.service.ts`）。
4. **管理员账号**：已创建 `admin@campus.edu`（UUID `a23e1892-663c-48fe-9685-58c0d1795579`），`profiles.role = 'super_admin'`（远程 Supabase 与本地开发库均已设置；密码不在仓库与本文档中记录，首次登录后请立即在管理后台修改密码）。真实登录返回 role=super_admin，管理接口 200。
5. **真实环境验证**：`smoke-test.py` 53 项全部通过（真实 Supabase Auth + 本地 PostgreSQL 数据）；真实 Supabase PostgREST / RLS 在线验证 30 项全部通过（anon / 普通用户 / 第二个用户 / 管理员四类身份）；过程中创建的 `e2e_*` 与 `real_test_*` 测试用户、临时店铺与收藏均已清理，远程 `auth.users` 仅保留管理员账号。
6. **结构说明**：当前本地开发后端连接本地 PostgreSQL（`DATABASE_URL` 为空），Auth 走真实 Supabase；因此如修改远程/本地任一数据库的 `profiles.role`，本地开发时需同步本地库，生产环境后端连接哪个库就以该库为权威。

生产部署已完成（2026-12-28）：

1. **Railway 后端**：环境变量已配置 `SUPABASE_URL=https://ewuemofxypdocauxgusx.supabase.co`、`SUPABASE_ANON_KEY`（legacy anon JWT，密钥不入库）、`SUPABASE_JWT_AUD=authenticated`，`SUPABASE_JWT_SECRET` 留空走 JWKS；已删除旧 `JWT_SECRET / ADMIN_USERNAME / ADMIN_PASSWORD`。已部署 v0.6.0 并验证 `/health` 返回 `version: "0.6.0"`，生产数据库为同一 Supabase 项目（已执行迁移）。
2. **Cloudflare Pages**：管理后台 `campus-food-map-admin` 与用户端 `campus-food-map-h5` 已发布 v0.6.0 到生产分支 `main`；线上首页引用的资源哈希与本地产物一致，资源内联 `https://campus-food-map-api-production.up.railway.app/api`，线上 `admin` / `h5` 首页均返回 200。
3. **Cloudflare 构建说明**：管理后台构建需内联 `VITE_API_BASE_URL=https://campus-food-map-api-production.up.railway.app/api`（否则回退 `/api`）；用户端生产接口读取 `.env.production` 的 HTTPS Railway 地址。两端产物均已通过红线扫描（无 `127.0.0.1 / localhost / 41485 / <web-view>`）。
4. **Android APK**：已使用 HBuilderX 5.39 Linux 与 DCloud 云端证书完成云打包，产物见第六节。
5. **仍需人工处理**：
   - 首次登录管理后台后立即修改 `admin@campus.edu` 初始密码；
   - 如后续启用邮箱验证 / 找回密码邮件，请在 Supabase Auth 中将 `site_url` 从默认 `http://localhost:3000` 改为正式前端 HTTPS 域名；
   - Android 真机安装与运行验收（当前沙箱无真机 / 模拟器）；
   - `.env`、真实 anon / service_role key、PAT、Cloudflare / Railway / DCloud 凭据均不得提交到仓库；建议上线后轮换为最小权限 Token。

## 五、Cloudflare Pages 与 Railway 部署结果（2026-12-28）

- **Railway**：项目 `campus-food-map-api` / 服务 `campus-food-map-api` / 生产环境已部署 v0.6.0，线上健康检查返回 `version: "0.6.0"`；生产环境变量已切换为 Supabase Auth 方案并移除旧管理员认证变量。
- **Cloudflare Pages**：`campus-food-map-admin`、`campus-food-map-h5` 均已完成 v0.6.0 生产部署（`main` 分支）。线上首页资产哈希与本地 `admin/dist`、`app/dist/build/h5` 一致；管理后台与 H5 资源内联 Railway HTTPS API，线上页面返回 200。
- **线上接口验收**：生产 API 16 项核心断言 + CORS 白名单通过（详见第三节续）；测试数据已清理。

## 六、Android 云端打包记录（2026-12-28）

| 项目 | 结果 |
| --- | --- |
| 打包工具 | HBuilderX 5.39 Linux x64 CLI（`/opt/HBuilderX`）+ DCloud 账号登录 |
| 应用 appid / 包名 | `__UNI__EE3DA10` / `com.campus.foodmap` |
| 证书方式 | 云端证书（`--android.androidpacktype 3`） |
| 版本 | `versionName = v0.6.0`，`versionCode = 600` |
| 打包结果 | `status = OK`（云端排队后约 18:37 完成） |
| 产物 | `release/campus-food-map-v0.6.0.apk`（36 MB，SHA-256 `c3598706b07b8b4ae4dfee82d6407d34d207d160c9e545d7697e1e4d5f71bbcf`） |
| 包内核对 | 内嵌 API `https://campus-food-map-api-production.up.railway.app/api`；`app-service.js` 含版本 `v0.6.0`；无 `127.0.0.1 / localhost / 41485 / <web-view>` |
| 待人工 | 未进行真机安装与运行验收（沙箱无 Android 设备）；需在 Android 8.0+ 手机上安装 `release/campus-food-map-v0.6.0.apk` 复测；安装前建议卸载旧版签名 APK |

> DCloud 云打包下载地址为临时地址，后续请以工作区 `release/campus-food-map-v0.6.0.apk` 为准。
