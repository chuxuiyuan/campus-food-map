# AGENTS.md · 校园食集（Campus Eats）

> 适用范围：本仓库三端（`app/`、`admin/`、`server/`）全部代码、文档与提交。
> 当前版本基线：**v0.9.8**（以 `README.md`、三端 `package.json`、`app/src/manifest.json`、`app/src/utils/constants.js` 为准）。
> 跨工具通用：在 Trae（开启「将 AGENTS.md 包含在上下文中」）、Cursor、Claude Code、Windsurf 等 IDE 中均可生效。
> Trae 模块专属补充规则见 `.trae/rules/`（`backend/`、`frontend/`、`app/`），提交信息规则见 `.trae/rules/git-message.md`。

---

## 一、项目介绍

校园食集（Campus Eats）收录校内食堂窗口、校内小吃与周边餐饮，由三端组成：

| 模块 | 技术栈 | 目录 | 默认地址 |
| --- | --- | --- | --- |
| 用户端（H5 + Android） | UniApp（Vue 3 + Vite，原生页面） | `app/` | H5 开发 `http://localhost:5174` |
| 管理后台 | Vue 3 + Element Plus + Vite + Pinia | `admin/` | 开发 `http://localhost:5173` |
| 后端 API | NestJS 11 + TypeORM 0.3 + PostgreSQL 16 | `server/` | `http://localhost:3000/api`（Swagger `/api/docs`） |

数据流：用户端通过 `uni.request` 只读公开接口（仅 `published` 店铺、启用分类、已发布榜单）；管理后台不直接访问数据库，全部经 REST API + Bearer Token；后端是店铺数据的唯一权威来源。用户端网络成功时覆盖本地缓存，失败时读取缓存，无缓存回退内置示例数据（`app/src/data/sample-shops.json`）。

当前版本（v0.9.0）主要能力：

- **关闭匿名展示与昵称规范（v0.9.0）**：帖子 / 评论 / 评价 / 评分统一显示 `profiles.nickname`（未设置显示「未设置昵称」）；不显示「匿名用户 / 匿名同学」，无匿名发布选项；昵称由后端按当前登录账号写入，前端传入 `author_name / author_id` 被忽略或白名单拒绝；未设置昵称时前后端均引导先完善资料；修改昵称后新内容使用新昵称；不公开手机号、邮箱；游客可浏览公开内容但不能发帖、评论、评分、投票、关注、发私信
- **用户评分与评价（v0.9.0）**：`shop_ratings`（`(shop_id, user_id)` 唯一、`score` 1–5 支持 0.5 半星、`review` ≤1000、`status active/hidden/deleted`、`hidden_reason / handled_by / handled_at`）；登录用户提交 / 修改 / 删除自己的评分与评价，游客可查看；`GET /api/shops/:id/ratings|rating-summary|admin-rating`；平均分 / 评分人数 / 星级分布 / 当前用户评分实时按 `status=active` 计算；**无有效评分时 `averageScore / averageRating / user_rating = null`、`ratingCount = 0`，前端显示「暂无评分」，不得显示 `0.0` 或使用默认 / 模拟评分 / 平台测评代替**；前端只提交 `score / review`，禁止 `rating / ranking / author_name`（白名单 400）
- **平台测评（v0.9.0）**：`admin_shop_ratings`（`(shop_id, admin_id)` 唯一，管理员评分与用户评分分开存储）；管理员设置 / 修改 / 删除平台测评必须填写原因并写入 `shop_rating_audit`；管理员不能修改用户评分分值；店铺详情同时展示学生评分与平台测评（平台测评单独标注）
- **恶意评分处理与审计（v0.9.0）**：管理员隐藏 / 删除 / 恢复疑似恶意评分必须填写原因（管理后台删除二次确认），不能直接改分值；`shop_rating_audit` 记录操作人 / 店铺 / 评分 / 操作类型 / 旧新分值 / 原因 / 时间；处理结果发送站内通知；`user_admin_status.rating_allowed / profiles.can_rate=false` 可限制严重违规账号评分权限；`GET /api/admin/ratings`、`/admin/ratings/:id/hide|restore|delete|audit`、`/admin/shops/:id/rating-audit`、`/admin/operation-logs`
- **自动榜单（v0.9.0）**：`rankings.type / rule_config / calculation_note`；`high_score` 高分榜（仅 active 用户评分，**无有效评分或评分人数不足 `minRatingCount` 的店铺不进榜**，可选 `includeAdminRating` 综合分并公开权重计算方式）、`popular` 人气榜（收藏 × 权重 + `shops.view_count` × 权重 + 评价数 × 权重）、`recent_good` 好评榜（近 `timeRangeDays` 天评分均分）、`editor_pick` 编辑推荐榜（平台测评均分，与高分榜区分）；管理员可创建 / 编辑规则（分类、时间范围、最少评分人数、数量）/ 发布 / 下架；不能改用户评分、不能新建手工榜、不能手动加条目或指定第一名；公开接口只返回 `published` 店铺与后端 `rank / score`；规则见 `docs/ranking.md`
- **帖子管理与置顶有效期（v0.9.0）**：管理员隐藏 / 恢复 / 删除 / 置顶（`POST/DELETE /api/admin/posts/:id/pin`，支持 `expiresAt / pinExpiresAt / expiresInHours / expiresInDays`，过期自动取消）/ 加精（`POST/DELETE /api/admin/posts/:id/feature`）；隐藏或删除帖子自动取消置顶且不能再置顶；普通用户不能置顶 / 加精；操作写入 `admin_operation_logs`
- **后台用户管理（v0.9.0）**：`user_admin_status` 表（`status active/muted/banned`、`rating_allowed`、`muted_until`、`reason`、`updated_by`）；`GET /api/admin/users|:id|:id/posts|comments|ratings|reports|audit`、`PATCH /api/admin/users/:id/rating-permission|mute|unmute|ban|unban`（原因必填并写 `admin_operation_logs`）；列表显示 ID / 昵称 / 头像 / 注册时间 / 最近登录时间 / 账号状态与帖子 / 评论 / 评分 / 举报数量，支持昵称或用户 ID 搜索、注册时间与状态筛选；**不显示手机号、邮箱、密码、登录凭证与私信内容，不支持导出用户敏感数据，管理员不能修改用户密码**；被禁言 / 封禁用户不能发帖、评论、评分、投票、发私信，被封禁用户不能登录；普通用户 403、未登录 401；管理员角色只能数据库配置（`trg_profiles_role_guard`）
- **管理后台（v0.9.0）**：新增评分审核与评价管理 `/ratings`、平台测评 `/platform-ratings`、用户管理 `/users`、操作日志 `/operation-logs`；榜单管理 `/rankings` 支持规则配置、自动预览 / 发布 / 下架；帖子管理新增隐藏与置顶有效期；保留店铺审核 / 店铺管理 / 分类管理 / 社区统计 / 商家认领审核 / 管理员信息 / 退出登录 / 举报处理
- **私信（v0.8.0）**：`conversations / conversation_participants / messages`；登录用户可向其他已存在用户发起会话并发送文本消息（第一版不支持语音 / 视频 / 文件），会话最多 2 名参与者，`(conversation_id, user_id)` 唯一；只能查看自己参与的会话与消息；会话列表含对方昵称、最后消息与时间、未读数；支持历史消息与标记已读；禁止向自己发送；`sender_id` 必须由后端按当前登录用户生成，忽略前端传入；管理员仅能在举报处理中查看被举报私信
- **关注（v0.8.0）**：`user_follows`（`(follower_id, following_id)` 唯一、禁止自关注）；关注 / 取消关注 / 关注列表 / 粉丝列表 / 公开个人主页（关注数、粉丝数、帖子）；社区首页「关注」内容流（`GET /api/posts?feed=following`，需登录）；新帖发布后向粉丝写入站内通知；不做关注审核
- **站内通知（v0.8.0）**：`notifications` 表与 `/api/notifications` 接口（列表 / 单条已读 / 全部已读）；通知来源含新帖粉丝通知、商家认领审核结果（通过 / 驳回 / 解除）
- **商家认领（v0.8.0）**：`shop_claims` 表（`pending / approved / rejected / revoked`）；登录用户选择已有已上架店铺提交 `contact / reason`；每个店铺仅允许一个 `approved` 认领；管理员审核通过绑定申请人、驳回必须填写原因、可解除认领；审核结果通过站内通知发送；已认领店铺公开显示「已认证商家」；商家仅可通过 `PATCH /api/shops/:id` 维护已认领店铺基础信息（不可修改 `status / categoryId`，不可审核其他店铺）；前端 `user_id / applicant_id` 忽略
- **社区增强（v0.8.0）**：帖子图片 `images TEXT[]`（最多 9 张）、分类 `category`（`food / shop / help`）、置顶 `is_pinned`、加精 `is_featured`；公开列表支持 `category / sort(latest|hot|recommended) / feed(following)`；管理后台支持置顶 / 加精；数据概览新增社区、关注与商家统计
- **管理后台（v0.8.0）**：新增私信举报管理（`/message-reports`）、商家认领审核 / 已认证商家管理 / 解除认领（`/shop-claims`）、关注关系查看（`/follows`）；社区管理新增置顶 / 加精；保留店铺审核、店铺管理、榜单管理、帖子 / 评论 / 举报管理、分类管理、管理员信息、退出登录
- 登录优先启动：`pages.json` 首个页面为登录注册页（登录 / 注册 / 游客登录），已登录直接进入首页；退出登录返回登录页；首页不再展示「最新榜单」横向栏，最新榜单并入「全部榜单」页
- 社区：帖子发布 / 编辑 / 删除、评论、点赞、举报（帖子 / 评论）、我的帖子；帖子投票 `votes / vote_options / vote_records`（同一用户同一投票只能投一次）与投票列表 / 详情页
- 权限：游客可浏览店铺、全部榜单、社区帖子与评论；评论、收藏、投票、发帖、点赞、举报、上传店铺必须登录；未登录受限操作跳转登录并记录原页面与待续操作，登录后返回并继续；管理后台新增社区管理（帖子 / 评论 / 举报）与管理员信息页（账号资料 / 切换用户端 / 退出登录）
- 发帖昵称（author_id / author_name）：帖子与评论的 `author_id` / `author_name` 由后端从当前登录用户与 `profiles.nickname` 生成；前端传入 `author_name / authorName` 一律忽略；发帖页不提供昵称输入，无昵称时提示先到个人资料完善；禁止伪造作者；管理后台作者昵称来自账号资料
- 旧版店铺人气投票 `votes` 已重命名为 `shop_votes`（保留历史数据），新增社区 7 表与完整 RLS；v0.7.0 另含作者字段迁移（`posts / post_comments.author_id / author_name`、外键、一致性约束与 RLS 防伪造）

- 店铺目录、分类、搜索、排序、收藏、随机推荐、JSON 导入导出
- 店铺后台审核（`pending / published / rejected / offline`）与来源区分（`admin / user`）
- 榜单管理（`draft / published / offline`）与公开只读榜单
- 店铺评价（`published / hidden`，同设备同店每日限 1 条）与人气投票（同设备同店每日 1 票）
- **Supabase Auth 云端账号系统（方案 A）**：邮箱密码注册 / 登录 / 退出 / 刷新（暂不支持手机号短信登录），用户与管理员统一走 Supabase Auth；`profiles` 保存昵称、头像与角色（默认 `user`，管理员角色仅由数据库配置，不开放管理员注册）；保留游客浏览
- 用户端登录页、注册页、个人中心、我的提交页；上传店铺改为需登录（固定 `pending`、`source=user`、`submitted_by=当前用户`，同用户 10 分钟最多 5 次），未登录点击提示登录
- 云端收藏 `favorites`（`user_id + shop_id` 唯一）与 `/api/favorites` 接口：登录后同步云端并保留本地缓存；`shop_reviews` 审核记录（通过 / 驳回原因 / 审核人）
- 管理后台邮箱密码登录 + 管理员角色校验（普通用户 403 并跳转用户端），展示提交用户与审核记录；继续审核店铺、管理榜单 / 评价投票 / 社区内容 / 分类 / 数据备份，提供管理员信息与切换到用户端入口
- Supabase RLS 策略（游客只读 published 内容；普通用户仅管理自己的提交 / 收藏 / 昵称头像；管理员由 `is_admin()` 授权）；公开封面图上传（同 IP 10 分钟最多 10 张，单张 ≤ 5MB，MIME + 扩展名 + 魔数三重校验）

---

## 二、本地启动与验证

### 1. 环境要求

- Node.js 20+（验证环境 Node 22）与 npm
- PostgreSQL 16（推荐 Docker：`docker compose up -d postgres`，库名 `campus_food`）
- Git 2.30+；Android 真机 / 云打包需安装 HBuilderX

### 2. 环境变量（只填本机，切勿提交）

```bash
cp server/.env.example server/.env
# 至少填写：DB_PASSWORD、SUPABASE_URL、SUPABASE_ANON_KEY（旧版 HS256 Supabase 项目再填 SUPABASE_JWT_SECRET）
# 本地无真实 Supabase 项目时可用 node scripts/mock-supabase-auth.mjs 启动测试桩（仅开发测试）

cp app/.env.development.example app/.env.development
# 填写运行后端电脑的局域网 IP：VITE_API_BASE_URL=http://<电脑局域网IP>:3000/api

cp admin/.env.example admin/.env
# 留空即走 Vite 代理到 http://127.0.0.1:3000
```

`server/.env`、`app/.env.development`、`app/.env.local` 均被 `.gitignore` 忽略；`.env.example` / `.env.production` 只放模板或线上 HTTPS 地址。

### 3. 启动三端开发服务

```bash
# 终端 1：后端 http://localhost:3000/api
cd server
npm install
npm run migration:run      # 首次建表（synchronize 固定为 false）：执行初始 TypeORM 迁移
# 全新本地库可直接执行 server/sql/schema.sql；升级库按顺序执行 server/sql/migrations/*.sql（v0.3→v0.9 增量 SQL，单事务、可重复执行），含 v0.6 Supabase Auth、v0.7 社区 / 投票 / RLS / 作者昵称、v0.8.0 私信 / 关注 / 商家认领 / 通知与 v0.9.0 评分 / 平台测评 / 自动榜单 / 帖子置顶有效期迁移；迁移前必须先备份（server/scripts/backup-db.sh）
npm run seed               # 可选：初始化分类 / 示例店铺（v0.6 起不再创建本地管理员）
npm run start:dev

# 终端 2：管理后台 http://localhost:5173
cd admin
npm install
npm run dev

# 终端 3：用户端 H5 http://localhost:5174
cd app
npm install
npm run dev:h5
```

### 4. 常用验证

| 检查项 | 命令 / 位置 | 期望 |
| --- | --- | --- |
| 后端健康 | `curl http://localhost:3000/api/health` | `{"code":0,"message":"ok",...}` |
| 后端探活 | `curl http://localhost:3000/health` | `{"status":"ok",...}` |
| Swagger | `http://localhost:3000/api/docs` | 正常渲染（`SWAGGER_ENABLED=true` 时） |
| 后端构建 | `cd server && npm run build` | 通过 |
| 接口冒烟 | `ADMIN_EMAIL=<管理员邮箱> ADMIN_PASSWORD=<管理员密码> npm run test:e2e`（需后端运行在 3000 端口；管理员已配置 `profiles.role`）；`python3 server/scripts/community-test.py`；`python3 server/scripts/acceptance-v0_7_0.py`；`python3 server/scripts/acceptance-v0_8_0.py`；`python3 server/scripts/acceptance-v0_9_0.py`；`python3 server/scripts/rls-test.py`；`python3 server/scripts/rls-v0_8_0-test.py`；`python3 server/scripts/rls-v0_9_0-test.py` | 全部断言通过（smoke 53 / community 65 / v0.7 验收 35 / v0.8 验收 39 项脚本 40 检查 / v0.9 验收 89 / RLS 79 / v0.8 RLS 47 / v0.9 RLS 57） |
| 管理后台构建 | `cd admin && npm run build` | 输出 `admin/dist/` |
| 用户端构建 | `cd app && npm run build:h5` / `npm run build:app` | 通过；生产构建拒绝非 HTTPS 与本地地址 |

> APK 只能由 HBuilderX 真机运行或云打包生成，仓库不包含自建 WebView 壳；`release/` 与构建产物不入库。

---

## 三、核心业务规则（不得绕过）

### 1. 统一响应与错误码

- 成功：`{ "code": 0, "message": "ok", "data": ... }`（由全局 `TransformInterceptor` 包装，控制器直接返回业务数据）
- 失败：`{ "code": <HTTP 状态码>, "message": "<可直接展示的中文说明>", "data": null }`
- 分页：`{ list, total, page, pageSize, totalPages }`
- 错误码：`400 / 401 / 403 / 404 / 409 / 413 / 429 / 500`；任何响应不得包含密码哈希、`SUPABASE_ANON_KEY`、`SUPABASE_SERVICE_ROLE_KEY`、`SUPABASE_JWT_SECRET`、内部堆栈、SQL 或文件路径
- 全局 `ValidationPipe` 开启 `whitelist + forbidNonWhitelisted`：DTO 未声明字段直接 400；帖子 / 评论 DTO 为兼容仅声明 `author_name / authorName` 但 Service 忽略其值，作者昵称始终由后端读取 `profiles.nickname` 生成（`authorId / userId` 等仍被白名单拒绝）

### 2. 鉴权与守卫链（v0.6.0 · 方案 A）

- 用户与管理员统一使用 **Supabase Auth** 邮箱密码登录；后端 `POST /api/auth/register|login|refresh|logout` 代理 Supabase Auth（密码与会话由 Supabase 管理），`GET/PATCH /api/auth/profile`、`POST /api/auth/change-password` 维护 `profiles`
- 全局守卫顺序：限流（120 次/分钟，注册 / 登录 10 次/分钟）→ Supabase JWT 鉴权（`@Public()` 白名单；`@RequireAuth()` 可覆盖类级公开）→ 角色校验（`profiles.role`；`/admin/**` 默认要求 `admin / super_admin`，删除分类仅 `super_admin`）
- 接口鉴权使用 `Authorization: Bearer <Supabase access token>`；后端校验 Supabase JWT（旧版 HS256 `SUPABASE_JWT_SECRET` 或新版 JWKS RS256/ES256/EdDSA，校验 `aud` / 过期时间）并按 `profiles` 加载当前角色
- 管理员**不开放注册**：注册接口固定创建 `role='user'`；管理员角色由数据库配置（`UPDATE profiles SET role = 'super_admin' WHERE id = '<uuid>'`）；前端隐藏按钮不替代后端权限校验
- 源码、`.env.example`、种子脚本、公开 SQL 中不得写死任何账号密码或真实密钥；`SUPABASE_SERVICE_ROLE_KEY` 只能保存在后端环境变量
- 生产环境必须配置 HTTPS 的 `SUPABASE_URL` 与 `SUPABASE_ANON_KEY`（缺失或本地回环地址拒绝启动）；`.env` 中旧 `JWT_SECRET / ADMIN_USERNAME / ADMIN_PASSWORD` 已废弃

### 3. 店铺状态机（`shops.status`）

```text
新增（管理端 / 用户端）→ pending
pending   → approve  → published（记录 reviewed_at / reviewed_by，清空 review_note）
pending   → reject   → rejected（review_note 必填，1–500 字）
published → offline  → offline
published / rejected 编辑保存 → pending（重新审核，清空审核信息）
rejected / offline → resubmit → pending
offline 店铺需先 resubmit 回到 pending，再 approve
```

- 新增店铺（含管理端）固定 `pending`，请求体传 `status` 等字段直接 400；用户提交需登录，固定 `source=user`、`submitted_by=当前用户`（`submitter_device_id` 仅保留历史字段），并在审核通过 / 驳回时于同一事务写入 `shop_reviews`
- **公开接口（列表 / 详情 / 分类 / 榜单 / 评价 / 投票 / 上传店铺）只读 `status='published'` 且分类 `status='active'` 的店铺**；`pending / rejected / offline` 在公开列表不可见、详情 404
- 管理端 `status=pending` 时，用户提交的店铺优先展示；管理端响应返回提交用户 `submitter` 与审核记录 `reviewHistory`；驳回原因与审核记录通过「我的提交」返回本人（用户只能看到自己的提交）
- 店铺 `source` 仅管理端可见；公开接口不返回 `submitterDeviceId`，管理端设备标识脱敏（首 4 + `****` + 末 4，长度 ≤ 8 显示 `****`）

### 4. 榜单、评价、投票与社区

- 榜单 `status`：`draft / published / offline`；新建默认 `draft`，直接传 `published` 400；公开接口只返回 `published`
- 榜单只能添加 `published` 店铺；发布前校验标题非空、至少一个店铺、全部店铺已上架；公开榜单详情只展示 `published` 且分类 `active` 的店铺条目，按 `ranking_items.sort` 升序
- 删除榜单 / 删除店铺会同步清理 `ranking_items`（事务 + 外键 CASCADE）
- 评价 `status`：`published / hidden`；公开列表只返回 `published`，并返回 `averageRating / reviewCount`
- `deviceId` 必须匹配 `^[A-Za-z0-9_-]{8,64}$`；同一设备对同一店铺每个 Asia/Shanghai 自然日限 1 条评价、1 票（并发冲突由唯一约束兜底转 400）；取消投票仅删除今日记录，取消后可重投
- 公开接口不返回评价 / 投票的 `deviceId`、`status`；管理端 `deviceId` 脱敏展示
- 店铺列表 / 详情 / 管理端返回 `voteCount / todayVoteCount / reviewCount / reviewAvg`；详情传合法 `deviceId` 时返回 `hasVotedToday`
- 店铺公开提交与公开图片上传有限流（内存滑动窗口：设备 10 分钟 5 次 / IP 10 分钟 10 张），超出 429 并记录日志
- v0.7.0 权限：店铺评价提交 / 店铺人气投票提交与取消均需登录（读取评价列表、榜单、帖子、评论允许游客）；帖子 / 评论 / 投票 `status` 仅允许 `published / hidden`，公开接口只返回 `published` 且评论需所属帖子正常；普通用户只能编辑 / 删除自己的帖子与评论（管理员可删除违规内容）；`post_likes (user_id, post_id)`、`vote_records (user_id, vote_id)`、`favorites (user_id, shop_id)` 唯一；举报默认 `pending`，仅管理员可处理；管理下架帖子同步隐藏关联投票并处理相关举报
- v0.7.0 发帖昵称：`posts / post_comments` 必须保存 `author_id = user_id` 与后端生成的 `author_name = btrim(profiles.nickname)`；前端不提供发帖昵称输入，只读展示当前账号昵称；前端传入 `author_name / authorName` 忽略；账号无昵称时发帖 / 评论返回 400「请先在个人资料中完善昵称后再发帖 / 评论」；注册未填昵称默认使用邮箱前缀（最多 20 字）；修改昵称仅在个人资料中完成；管理后台作者昵称来自 `profiles.nickname`
- v0.7.0 社区页面：`pages/community/index|detail|create|my-posts`、`pages/votes/index|detail`；未登录点击受限操作通过 `utils/auth-guard.js` 记录当前页面与待续操作，登录成功后返回原页面并在 `onShow` 继续执行；游客可查看社区帖子与评论
- v0.9.0 评分与榜单规则（含修订版）：关闭匿名展示，帖子 / 评论 / 评价 / 评分统一显示 `profiles.nickname`（未设置为「未设置昵称」），不显示匿名用户 / 匿名同学，不提供匿名发布；昵称由后端写入，前端 `author_name / author_id` 忽略 / 拒绝；无有效评分时汇总返回 `null` / 0 人，前端显示「暂无评分」不得显示 `0.0` 或使用默认 / 模拟 / 平台测评代替，无有效评分店铺不进入高分榜；评分 / 修改 / 删除评分必须登录且仅能操作自己的记录；游客可查看评分、评价、平台测评与公开榜单；`score` 仅接受 1–5 的 0.5 步进数值，DTO 白名单拒绝 `rating / ranking / author_name`；评分与平台测评分开存储，管理员不能修改用户评分，仅可隐藏 / 删除 / 恢复且必须填写原因；登录用户可通过 `POST /api/reports`（`targetType=rating`）举报他人公开 `active` 评分，不能举报自己的评分，管理员可在举报列表与评分详情查看举报记录，隐藏 / 删除评分时自动标记相关待处理举报为 `resolved`；榜单只展示 `published` 店铺，自动榜单由后端实时计算且不能手工指定第一名，前端展示 `rank / score` 与公开 `calculationNote`；帖子置顶 / 加精仅管理员可操作，隐藏或删除自动取消置顶，过期置顶自动失效；评分变化、隐藏 / 删除、店铺下架后榜单自动重算；账号状态（`user_admin_status`）禁言 / 封禁 / 评分权限在服务层、JWT 守卫与 RLS 多层校验，管理操作原因必填并写 `admin_operation_logs`，管理员角色只能数据库配置，管理后台不显示手机号 / 邮箱 / 密码 / 登录凭证 / 私信正文
- v0.8.0 社交与商家规则：私信 / 关注 / 取消关注 / 商家认领必须登录（未登录 401）；普通用户只能访问自己的会话 / 消息 / 关注关系 / 认领申请 / 通知（越权返回 403 或 404 且不泄露内容）；`sender_id`、`applicant_id`、通知 `user_id` 均由后端按登录用户生成，忽略前端传入；禁止向自己发送私信 / 关注自己 / 重复认领已认证店铺；一个会话最多 2 名参与者；`shop_claims` 每个店铺仅一个 `approved`（部分唯一索引兜底），驳回必须填写 `reviewNote`，审核结果写入站内通知；商家仅可 `PATCH /api/shops/:id` 维护已认领店铺基础字段（不触碰 `status / categoryId`），商家与普通用户访问 `/api/admin/**` 一律 403；帖子 `images` 仅允许公开上传返回的 URL（最多 9 张）、`category` 仅 `food / shop / help`；置顶 / 加精仅管理员可操作；公开帖子 / 评论 / 投票 / 店铺仍只返回公开状态；私信举报仅管理员可在举报处理中查看被举报消息；站点内不新增 `<web-view>`、不硬编码本地地址

### 5. 用户端数据与离线策略

- 接口地址优先级：**设置页保存的地址** > `VITE_API_BASE_URL` > 未配置（请求失败并回退缓存 / 示例）；**禁止硬编码任何接口地址**
- 生产构建（H5 / 云打包）强制要求 HTTPS，拒绝 `localhost` / `127.0.0.1` / 内网 IP / `41485`；`app/.env.production` 只放线上 HTTPS 地址
- 同步线上数据成功 → 覆盖店铺 / 分类缓存并写 `campus_food_meta`；失败 → 读取缓存并提示「离线缓存」；无缓存 → 回退内置示例数据，不得白屏
- 详情页接口失败回退缓存；收藏本地缓存 `campus_food_favorites` 保留，登录后自动与云端 `favorites` 同步（`/api/favorites`、`PUT /api/favorites/sync`），离线操作标记 dirty 待联网并入
- 用户端包含登录 / 注册 / 个人中心 / 我的提交 / 社区 / 投票页面；**v0.7.0 起登录页为 `pages.json` 首个页面，已登录用户自动进入首页**；游客可浏览公开内容但评论 / 收藏 / 投票 / 发帖 / 点赞 / 举报 / 上传店铺 / 我的收藏 / 我的帖子必须登录（前端跳转登录不能替代后端校验）；收藏查看与操作同样要求登录，不再提供游客本地收藏视图；用户端不提供店铺编辑 / 删除入口，店铺维护、审核、榜单、评价投票与社区内容管理统一在管理后台完成

### 6. 图片上传

- 仅允许 JPEG / PNG / WEBP，**MIME + 扩展名 + 文件魔数三重校验**；单张默认且上限 5MB（`MAX_FILE_SIZE` 只能调小）
- 文件名为 `YYYYMM/<uuid>.<ext>`，落盘 `server/uploads/`；`PUBLIC_BASE_URL` 生产环境必须为 HTTPS 且禁止回环地址
- 公开上传接口 `POST /api/upload/public` 需按 IP 限流；管理上传 `POST /api/upload` 需 JWT

---

## 四、安全红线（强约束）

- 禁止提交 `.env`、`.env.local`、`app/.env.development`、真实 `DATABASE_URL`、`JWT_SECRET`、管理员密码、Supabase `service_role` key，以及任何 `.npmrc` 中的私有 token
- 禁止提交 `node_modules/`、`dist/`、`build/`、`unpackage/`、`uploads/`、`release/`、`*.log`
- 禁止在源码中硬编码接口地址、密钥、默认管理员密码；禁止把 `127.0.0.1`、`localhost`、`41485` 作为正式接口地址
- 禁止在用户端引入 `<web-view>` 或恢复自建 WebView 壳工程；v0.7.0 起 `pages.json` 首个页面必须为登录页 `pages/login/index`（已登录直接进入首页 `pages/index/index`，游客可通过「游客登录」进入首页）
- 正式环境必须 HTTPS；生产 CORS 只放行 `CORS_ORIGIN` 白名单，禁止 `*` 与 `localhost` / `127.0.0.1`
- 禁止将 TypeORM `synchronize` 改为 `true`；生产表结构只通过迁移 SQL 维护；禁止绕过 Supabase RLS 最小权限策略（anon 只能读 published 内容，角色列不可由客户端更新）
- 禁止绕过店铺状态机、公开接口 `published` 过滤、榜单只含 `published` 店铺、`ValidationPipe` 白名单或设备每日限次规则
- 禁止在发帖 / 评论 / 评分 / 评价时接受前端昵称或伪造作者，禁止匿名展示与「匿名用户 / 匿名同学」文案；禁止信任 `author_name / authorId / userId / rating / ranking / role / status` 等客户端传入值；禁止信任前端传入的 `sender_id / senderId / applicant_id / userId`（私信发送者、认领申请人必须由后端根据登录账号生成）；禁止管理员直接修改用户评分分值、直接指定榜单第一名、查看用户私信正文或导出用户敏感数据；禁止删除现有店铺、榜单、账号与社区数据；数据库迁移前必须先备份（`server/scripts/backup-db.sh`）
- 禁止在响应或日志中输出密码哈希、Token、完整设备标识、内部堆栈、真实密钥

---

## 五、改动同步与提交规范

### 1. 文档同步（硬性要求）

| 改动类型 | 必须同步更新 |
| --- | --- |
| 新增 / 修改接口 | `docs/api.md`（涉及 curl 示例时同步 `docs/api-testing.md`） |
| 新增 / 修改表结构 | `docs/database.md` + `server/sql/migrations/` 新增增量 SQL（单事务、幂等、可重复执行）+ `server/sql/schema.sql` |
| 页面 / 功能 / 交互变化 | `README.md`、`docs/project-structure.md`（涉及目录变化时）、`docs/testing.md`（涉及验收项时） |
| 版本发布 | `docs/CHANGELOG.md` + 新建 `docs/deploy-status-vX_Y_Z.md` + 同步 `README.md` 与 `AGENTS.md` 版本号 + 三端 `package.json` + `app/src/manifest.json`（`versionName / versionCode`）+ `app/src/utils/constants.js`（`APP_VERSION`）+ 后端 `/health` 与 Swagger 版本号 |

### 2. 提交信息

使用中文 Conventional Commits 前缀（详见 `.trae/rules/git-message.md`）：

- `feat:` 新功能 / `fix:` 缺陷修复 / `docs:` 文档 / `chore:` 杂项 / `refactor:` 重构 / `test:` 测试
- 正文用 `-` 列出要点，说明动机与影响；一次提交聚焦一件事
- 提交前检查 `git status`，确认暂存区不含 `.env` / `node_modules` / `dist` / `unpackage` / `uploads` / `release`

### 3. 完成定义

提交前至少完成与改动相关的验证：

- 后端：`npm run build`；涉及接口时确认 `npm run test:e2e` 或手工 curl 通过
- 管理后台：`npm run build`；涉及界面时检查 1440 宽度无横向溢出、二次确认与空态正常
- 用户端：`npm run build:h5`（涉及 App 配置时再跑 `npm run build:app`）；涉及界面时检查 H5 页面与离线回退
- 任何情况下都不得提交本地环境文件或构建产物

---

## 六、Trae 规则文件与本文件的关系

- 本文件是**总纲**（跨工具通用），不要在 `.trae/rules/` 中整段复制，避免双源维护与内容漂移
- `.trae/rules/project_rules.md`：Trae 常驻通用规范（响应格式、安全红线、提交约束）
- `.trae/rules/git-message.md`：`scene: git_message`，约束 Trae 生成提交信息
- `.trae/rules/backend/nestjs-rules.md`：后端（`server/`）专属补充规则
- `.trae/rules/frontend/admin-rules.md`：管理后台（`admin/`）专属补充规则
- `.trae/rules/app/uniapp-rules.md`：用户端（`app/`）专属补充规则
- 优先级：用户当前输入 > 自定义智能体提示词 > 项目规则 / 本文件；当 AI 未遵守强约束时，在对话中显式复述该约束最有效

---

## 七、相关文档

| 文档 | 说明 |
| --- | --- |
| `README.md` | 项目总览、本地运行、环境变量、功能与部署说明 |
| `docs/project-structure.md` | 目录结构与各端职责 |
| `docs/api.md` / `docs/api-testing.md` | 接口清单、统一响应、鉴权与 curl 测试顺序 |
| `docs/database.md` | 表结构、索引、约束、状态机与迁移说明 |
| `docs/testing.md` | 测试用例与验收清单 |
| `docs/deploy.md` / `docs/deploy-free.md` | H5 部署、真机调试、HBuilderX 云打包与免费云部署 |
| `docs/CHANGELOG.md` | 版本更新说明 |
| `docs/migrate-to-trae.md` | 迁移到 Trae 的操作手册（AGENTS.md 启用、`.trae/rules/`、本地环境与验收清单） |
