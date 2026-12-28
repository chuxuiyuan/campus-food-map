# 校园食集（Campus Eats） v0.7.0 交付与部署说明（2026-12-28）

## 版本说明

- 项目正式更名为 **校园食集（Campus Eats）**；技术标识（仓库目录、包名、数据库名）保持不变以兼容既有部署。
- 版本统一为 **v0.7.0**：
  - 三端 `package.json`：`0.7.0`
  - 用户端 `app/src/manifest.json`：`versionName v0.7.0` / `versionCode 700`；`app/src/utils/constants.js`：`APP_VERSION = 'v0.7.0'`
  - 后端 `/health` 与 Swagger：`0.7.0`
  - 管理后台登录页与文档同步为 v0.7.0

## 本次交付内容（在既有 v0.7.0 基础上补全 / 修复）

- **品牌更名**：用户端（manifest、H5 标题、导航品牌、登录 / 注册 / 个人中心文案）、管理后台（标题、登录页、侧栏、管理员信息页）、后端 Swagger 标题、README / AGENTS / PRD / API / 数据库 / 测试文档统一为「校园食集（Campus Eats）」。
- **发帖昵称**：
  - `posts / post_comments` 新增 `author_id`（与 `user_id` 一致，关联 `profiles(id)` 与 Supabase `auth.users`）与 `author_name`（后端按 `profiles.nickname` 生成并冗余保存）；
  - 后端发帖 / 评论 / 编辑时读取当前登录用户与 `profiles.nickname`，并更新 `author_id / author_name`；`author_name / authorName` 前端传入值被忽略，`userId / authorId` 等字段被白名单拒绝 400；
  - 无昵称时返回 400 提示先到个人资料完善昵称；
  - 发帖页无昵称输入框，仅只读展示「发布身份（来自账号资料）」当前账号昵称；无昵称时提示并跳转个人中心；
  - 注册未填昵称默认使用邮箱前缀（截断 20 字）；个人中心提供昵称编辑与缺失提示；
  - 管理后台帖子 / 评论管理作者昵称来自账号资料。
- **管理员登录与管理后台**：
  - 管理员登录使用 Supabase Auth 并检查 `profiles.role`（`admin / super_admin` 进入管理后台；普通用户提示无权限、退出并跳转用户端）；路由守卫 `fetchProfile` 与后端 `/admin/**` 双重校验（普通用户 403，未登录 401）；
  - 新增「管理员信息」页（`/admin-info`）：展示昵称、邮箱、角色、账号 ID、创建 / 更新时间，提供刷新资料、切换到用户端、修改密码、退出登录；
  - 侧栏与顶部新增「用户端」切换入口；保留店铺审核、店铺管理、榜单管理、社区管理（帖子 / 评论 / 举报）、分类管理、数据备份、修改密码、退出登录。

### 数据库迁移

- 迁移文件（按顺序执行，执行前**必须先备份**）：
  1. `server/sql/migrations/20261228_v0_7_0_community_posts_votes.sql`
  2. `server/sql/migrations/20261228_v0_7_0_author_nickname.sql`（本次新增）
- 同步更新：`server/sql/schema.sql`
- 内容：
  - 旧店铺人气投票表 `votes` → `shop_votes`（`ALTER TABLE RENAME` 保留全部历史数据，原店铺投票功能继续使用 `shop_votes`）
  - 新增 `posts / post_comments / post_likes / votes（帖子投票）/ vote_options / vote_records / reports`
  - `posts.user_id` 关联 `profiles(id)`；Supabase 环境额外添加 `fk_posts_auth_user → auth.users(id)`
  - `post_likes (user_id, post_id)`、`vote_records (user_id, vote_id)`、`favorites (user_id, shop_id)` 唯一约束
  - 作者字段迁移：`posts / post_comments` 增加 `author_id / author_name`，按既有数据回填（`author_id = user_id`，`author_name = btrim(profiles.nickname)`），添加 `fk_*_author_profile`、`fk_*_author_auth_user`（Supabase）、`chk_*_author_same_user`、索引；更新帖子 / 评论 RLS 策略，强制 `author_id = auth.uid()` 且 `author_name` 与本人 `profiles.nickname` 一致，防止伪造作者昵称
  - 完整 RLS：游客只读正常状态内容，登录用户仅能写自己的数据，管理员（`profiles.role in ('admin','super_admin')`）可管理与处理举报
  - 不删除任何现有店铺、榜单、评价、收藏、账号、社区与旧人气投票数据；两支迁移均单事务、可重复执行

### 后端新增接口

- 帖子：`GET /api/posts`、`GET /api/posts/mine`、`GET /api/posts/:id`、`POST /api/posts`、`PATCH /api/posts/:id`、`DELETE /api/posts/:id`、`POST/DELETE /api/posts/:id/like`
- 评论：`GET /api/posts/:id/comments`、`POST /api/posts/:id/comments`、`DELETE /api/comments/:id`
- 投票：`GET /api/votes`、`GET /api/votes/:id`、`POST /api/votes`、`POST /api/votes/:id/options/:optionId`
- 举报：`POST /api/reports`
- 管理端：`GET /api/admin/posts`、`DELETE /api/admin/posts/:id`、`PATCH /api/admin/posts/:id/restore`、`GET /api/admin/comments`、`DELETE /api/admin/comments/:id`、`GET /api/admin/reports`、`PATCH /api/admin/reports/:id`
- 权限调整：店铺评价提交 `POST /api/shops/:id/reviews` 与店铺人气投票提交 / 取消 `POST/DELETE /api/shops/:id/vote` 自 v0.7.0 起需登录；公开读取评价列表保持不变
- 公开接口携带有效 Token 时可选解析用户，返回 `likedByMe / myOptionId`；无 Token 按游客处理

### 用户端页面与流程

- `pages.json` 首屏：`pages/login/index`（登录 / 注册 / 游客登录）；已登录自动 `reLaunch` 首页；退出登录回到登录页
- 首页移除「校园榜单 / 最新榜单」横向栏，保留搜索 / 分类 / 店铺列表 / 今天吃什么 / 上传店铺
- 全部榜单页新增「全部榜单 / 最新榜单」切换项，展示所有已发布榜单，最新榜单作为其中一项；榜单详情仍只展示 `published` 店铺
- 新增社区页面：`pages/community/index`、`detail`、`create`（发帖 / 编辑，可关联店铺并顺便创建投票；只读展示当前账号昵称，无昵称输入框）、`my-posts`
- 新增投票页面：`pages/votes/index`（列表 + 发起投票）、`detail`（结果 + 投票）
- 新增登录拦截与回跳：`app/src/utils/auth-guard.js`；游客可看店铺 / 榜单 / 帖子 / 评论，评论、收藏、投票、发帖、点赞、举报、上传店铺、我的收藏、我的帖子均拦截登录，登录后返回原页面并继续待续操作
- `cf-nav` 新增「社区」「投票」入口；个人中心新增「我的帖子」；收藏页未登录跳转登录

### 管理后台

- 新增「社区管理」页（路由 `/moderation`，`admin/src/views/Moderation.vue`）：
  - 帖子管理：搜索、状态筛选、删除违规（下架）、恢复展示
  - 评论管理：搜索、状态筛选、删除违规（隐藏）
  - 举报管理：状态 / 类型筛选、查看举报原因与目标摘要、删除违规内容、标记已处理、驳回举报
- 新增「管理员信息」页（路由 `/admin-info`，`admin/src/views/AdminInfo.vue`）：账号资料 / 角色 / 切换到用户端 / 修改密码 / 退出登录
- 普通用户登录管理后台时提示无权限、清除会话并跳转用户端首页；管理员可随时切换到用户端
- 保留店铺审核、店铺管理、榜单管理、评价与投票、社区管理、分类与数据管理页面

## 验证结果

详见 `docs/testing.md` 的「v0.7.0 更名 / 发帖昵称 / 管理员信息验收记录」：

- 后端 `npm run build`：通过
- 管理后台 `npm run build`：通过
- 用户端 `npm run build:h5` / `npm run build:app`：通过
- v0.7.0 交付验收 `server/scripts/acceptance-v0_7_0.py`：**35 / 35 通过**
- 社区 e2e `server/scripts/community-test.py`：**65 / 65 通过**
- RLS `server/scripts/rls-test.py`：**79 / 79 通过**（含 `author_id / author_name` 防伪造）
- v0.6 账号 / 收藏 / 店铺回归 `server/scripts/smoke-test.py`：**53 / 53 通过**
- 迁移验证：旧 v0.7 结构（无作者字段）+ 既有数据先 `pg_dump` 备份，再连续执行作者迁移两次均成功；旧数据回填正确，店铺 / 榜单数据保持；旧 `votes` 数据重命名保留
- `/health` 返回 `version: "0.7.0"`；`/api/shops` 仅返回 `published` 店铺
- Chromium H5：登录优先、游客浏览、发帖页只读显示当前账号昵称（无昵称输入框）、社区帖子 / 评论、游客投票跳转登录并回跳自动投票、榜单切换、退出回登录页均通过
- Chromium 管理后台：管理员登录进入 `/dashboard`、侧栏含社区管理与管理员信息、`/admin-info` 显示超级管理员与切换到用户端、退出确认返回登录页、普通用户登录被拒并跳转用户端均通过
- 红线扫描：`app/dist/build/{h5,app}` 与业务源码未发现 `<web-view>`、`127.0.0.1`、`localhost`、`41485`；管理后台第三方 axios 依赖内置 `localhost` 常量已如实记录

## 部署状态与步骤

**生产环境已升级并部署为 校园食集（Campus Eats） v0.7.0（2026-12-28）**：

| 项目 | 状态 / 地址 |
|---|---|
| Supabase 生产迁移 | 已先导出逻辑备份（数据 + `auth.users` + 约束 / RLS 元数据），再依次执行 `20261228_v0_7_0_community_posts_votes.sql` 与 `20261228_v0_7_0_author_nickname.sql`；原有 9 家店铺（8 已上架）、3 个榜单、10 个账号资料全部保留；新增社区 7 表、`author_id / author_name`、外键、一致性约束与 RLS 生效 |
| Railway 后端 | 已部署 v0.7.0，`GET /health` 返回 `version: "0.7.0"`；`https://campus-food-map-api-production.up.railway.app` |
| Cloudflare 管理后台 | 已重新构建并部署，`https://campus-food-map-admin.pages.dev`（生产部署 `fc0e4ab8-2686-4cd3-9f9e-8df8412b6473`） |
| Cloudflare H5 用户端 | 已重新构建并部署，`https://campus-food-map-h5.pages.dev`（生产部署 `3e27dfdb-4c3c-473e-9a53-f754d73db3b5`） |
| 生产验证 | `/health` 0.7.0；`/api/shops` 8 家全部 `published`；`/api/rankings` 3 个已发布；`/api/posts`、`/api/votes` 正常；管理员登录 `super_admin`、`/api/admin/posts` 200；Chromium 实测管理后台登录 / 数据概览 / 管理员信息 / 社区管理（帖子 / 评论 / 举报 Tab）与 H5 登录优先 / 游客登录首页 / 社区 / 全部榜单均通过 |

### 后续发布步骤（可复用）

1. **备份** Supabase 数据库（Dashboard → Database → Backups，或 `pg_dump` / 逻辑导出）；禁止未备份执行迁移。
2. 在 Supabase SQL Editor 按顺序执行 `server/sql/migrations/20261228_v0_7_0_community_posts_votes.sql` 与 `20261228_v0_7_0_author_nickname.sql`（均已幂等，生产已执行）。
3. 在 `server/` 执行 `railway up --service campus-food-map-api` 部署后端，验证 `GET /health` 返回 `version: "0.7.0"`。
4. 以生产 API 构建并部署前端：
   - `admin/`：`VITE_API_BASE_URL=https://campus-food-map-api-production.up.railway.app/api VITE_USER_APP_URL=https://campus-food-map-h5.pages.dev npm run build` → `wrangler pages deploy dist --project-name campus-food-map-admin --branch main`
   - `app/`：`npm run build:h5` → `wrangler pages deploy dist/build/h5 --project-name campus-food-map-h5 --branch main`
5. Android 安装包见下节。

### v0.7.0 APK 打包记录

- `app/dist/build/app` 已通过 `npm run build:app`（manifest `v0.7.0 / 700`，接口 Railway HTTPS，资源中包含校园食集新页面与昵称只读逻辑）。
- 使用 HBuilderX 5.39 Linux CLI + DCloud 账号登录提交云打包，云端返回「今日打包次数已达上限」；因此采用**本地测试签名打包**：
  - 以 v0.6.0 的 UniApp Android 基础包（`release/campus-food-map-v0.6.0.apk`）为壳，替换 `assets/apps/__UNI__EE3DA10/www` 为 v0.7.0 构建产物；
  - 修改应用名为「校园食集」，`versionName v0.7.0`，`versionCode 700`；
  - `apktool 3.0.3` 重建、`zipalign` 对齐、`apksigner` 使用本地测试证书签名（v1/v2/v3 校验通过）；
  - 产物：`release/campus-food-map-v0.7.0-local.apk`（`com.campus.foodmap`，36 MB）；
  - 因使用新的本地测试证书，安装前需先卸载旧签名 v0.6.0 APK；
  - 已上传至 Supabase Storage `temp-downloads` 并生成 7 天有效的临时签名下载链接（链接不写入仓库；对象 `campus-food-map-v0.7.0-local.apk`）。
- 如需正式发布，请在 DCloud 次数重置后使用正式证书重新云打包。

## 红线与限制

- 未发现 `<web-view>` / WebView 壳工程。
- 用户端页面、`app/dist/build/{h5,app}` 未发现 `127.0.0.1`、`localhost`、`41485`；仅本地开发代理 `app/vite.config.js`、后端安全校验 / 本地开发 CORS 代码包含回环地址检查或代理目标，不会进入正式构建产物与正式接口配置。管理后台构建产物中第三方 axios 依赖内部带有 `localhost` 字符串（URL 校验 / 浏览器环境回退用途），不是业务接口地址；`admin/src` 无硬编码回环地址。
- 未提交 `.env`、真实密钥或管理员密码；未删除任何现有店铺、榜单、账号与社区数据；迁移均先备份再执行。
- 第一版未实现：多层评论、私信、关注、图片上传（可后续接入 Supabase Storage）。
- DCloud 云端打包当日配额已满，v0.7.0 提供本地测试签名 APK；正式云打包与自有证书签名待后续执行。
