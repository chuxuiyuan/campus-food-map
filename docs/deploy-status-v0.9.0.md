# 校园食集（Campus Eats） v0.9.0 交付与部署说明

> 日期：2026-12-29　|　当前版本：`v0.9.0`（`versionName v0.9.0` / `versionCode 900`）

## 一、v0.8 已有功能（保留验证）

- 登录优先启动（`pages/login/index` 为 `pages.json` 首项：登录 / 注册 / 游客登录，已登录自动进首页）
- 店铺目录、分类、搜索、排序、收藏、随机推荐、JSON 导入导出、离线缓存
- 店铺审核状态机（`pending / published / rejected / offline`）与来源区分（`admin / user`）
- 榜单管理（`draft / published / offline`）与公开只读榜单（只含 `published` 店铺）
- 店铺评价 `reviews`（`published / hidden`）与店铺人气投票 `shop_votes`
- Supabase Auth 云端账号（邮箱密码、`profiles.role`、管理员不开放注册）、我的提交、云端收藏 `favorites`、`shop_reviews` 审核记录
- 社区帖子 / 评论 / 点赞 / 举报 / 我的帖子、帖子投票 `votes / vote_options / vote_records`、发帖昵称来自 `profiles.nickname`（忽略前端 `author_name`）
- 社区增强：帖子图片 `images`（最多 9 张）、分类 `category`（`food / shop / help`）、置顶 / 加精、关注流；私信 / 关注 / 站内通知 / 商家认领 / 公开个人主页
- 管理后台：店铺审核、店铺管理、榜单管理、评价与投票、社区管理、私信举报、商家认领、关注关系、分类管理、数据与备份、社区统计、管理员信息、退出登录
- 游客可浏览店铺、全部榜单、社区帖子与评论；管理接口未登录 401、普通用户 403

## 二、v0.9 新增功能

### 0. 关闭匿名展示与账号昵称（修订版）

- 帖子、评论、评价与评分记录统一显示 `profiles.nickname`（未设置显示「未设置昵称」）；不再展示「匿名用户 / 匿名同学」，不提供匿名发布选项
- 昵称由后端按当前登录账号写入，前端传入 `author_name / author_id` 被忽略或 DTO 白名单拒绝；修改昵称后新发布内容使用新昵称；未设置昵称时客户端与后端均引导先完善资料；不公开手机号、邮箱等敏感信息
- 游客可浏览公开内容，但不能发帖、评论、评分、投票、关注或发送私信（未登录返回 401）
- 无有效评分时 `rating-summary` 返回 `averageScore / averageRating / user_rating = null`、`ratingCount = 0`；店铺公开列表 / 详情 / 榜单 `rating = null`、`ratingSummary.averageScore = null`；前端显示「暂无评分」，不显示 `0.0`，不使用默认 / 模拟评分或平台测评代替；评分人数为 0 不显示星级分布与评价内容

### 0.1 后台用户管理与账号状态（修订版）

- 新增表 `user_admin_status`（`user_id / status / rating_allowed / muted_until / reason / updated_by / updated_at`）与 `profiles.last_login_at`；`admin_operation_logs` 新列（`id / admin_id / action / target_type / target_id / reason / created_at`）
- 新增接口：`GET /api/admin/users`、`GET /api/admin/users/:id`、`GET /api/admin/users/:id/posts|comments|ratings|reports|audit`、`PATCH /api/admin/users/:id/rating-permission|mute|unmute|ban|unban`（原因必填；普通用户 403、未登录 401）
- 用户列表显示 ID / 昵称 / 头像 / 注册时间 / 最近登录时间 / 账号状态与帖子 / 评论 / 评分 / 举报数量；支持按昵称或用户 ID 搜索、按注册时间与状态筛选；不显示手机号、邮箱、密码、登录凭证与私信内容；不支持导出用户敏感数据；管理员不能修改用户密码
- 禁止 / 恢复评分权限、禁言 / 解除禁言、封禁 / 解除封禁均写入账号状态与操作日志；被禁言 / 封禁用户不能发帖、评论、评分、投票、发私信；被封禁用户不能登录；历史内容默认保留，可单独隐藏 / 删除违规内容
- 管理后台新增用户管理 `/users`；私信举报处理不再展示私信正文（`messages_admin_all` 策略已删除，接口返回脱敏说明）

### 1. 用户评分与评价

- 新增表 `shop_ratings`：`id / shop_id / user_id / score / review / status / hidden_reason / handled_by / handled_at / created_at / updated_at`，`UNIQUE (shop_id, user_id)`，`score` 1–5 且仅支持 0.5 半星，`review` ≤1000 字，`status` 为 `active / hidden / deleted`
- 接口：
  - `POST /api/shops/:id/ratings`（登录）：提交评分与评价，body 仅 `{ score, review? }`；重复提交 409
  - `PATCH /api/shops/:id/ratings`（登录）：修改自己的评分与评价
  - `DELETE /api/shops/:id/ratings`（登录）：删除自己的评分与评价
  - `GET /api/shops/:id/ratings`（公开）：评分与评价分页列表（仅 `active`）
  - `GET /api/shops/:id/rating-summary`（公开）：实时平均分、评分人数、星级分布（`"1"` 至 `"5"` 每 0.5 档）、当前用户评分
- 规则：同一用户同店仅一条有效评分；评分范围 1–5 且仅 0.5 步进（后端 + 数据库 CHECK 双重校验）；只统计 `status = active`；隐藏 / 删除 / 恢复 / 修改后实时重算；前端不得提交 `rating / ranking / author_name`（DTO 白名单 400）
- 店铺详情公开响应新增 `ratingSummary { averageScore, ratingCount }`、`platformRating { score, count }`、`viewCount`

### 2. 管理员平台测评

- 新增表 `admin_shop_ratings`：`id / shop_id / admin_id / score / comment / created_at / updated_at`，`UNIQUE (shop_id, admin_id)`，与用户评分分开存储
- 接口：`GET /api/shops/:id/admin-rating`（公开）、`GET /api/admin/shops/:id/admin-rating`、`POST/PATCH/DELETE /api/admin/shops/:id/admin-rating`（管理员，均必须填写 `reason`）
- 规则：管理员不能修改普通用户评分分值；平台测评操作写入 `shop_rating_audit`（`admin_rating_create / update / delete`）；店铺详情同时展示学生评分与平台测评；普通用户调用管理员接口 403、未登录 401

### 3. 恶意评分处理与审计

- 新增表 `shop_rating_audit`：`id / shop_id / rating_id / operator_id / operator_role / action / old_score / new_score / reason / created_at`；新增 `admin_operation_logs` 记录其他管理操作
- 管理接口：
  - `GET /api/admin/ratings`、`GET /api/admin/ratings/stats`、`GET /api/admin/ratings/:id`、`GET /api/admin/ratings/:id/audit`
  - `PATCH /api/admin/ratings/:id/hide`（隐藏，必填原因）
  - `DELETE /api/admin/ratings/:id`（软删除，必填原因；管理后台二次确认）
  - `PATCH /api/admin/ratings/:id/restore`（恢复，必填原因）
  - `GET /api/admin/shops/:id/rating-audit`
  - `PATCH /api/admin/users/:id/rating-permission`（`profiles.can_rate` 限制 / 恢复评分权限）
  - `GET /api/admin/operation-logs`（别名 `/api/admin/logs`，合并评分审计与管理操作日志）
- 规则：管理员不能直接修改用户评分分值；普通用户不能删除他人评分；隐藏 / 删除 / 恢复必须填写原因并写入审计表；记录操作人、店铺、评分、操作类型、旧 / 新分值、原因与时间；处理结果发送站内通知（`type = rating_moderation`）；被限制评分权限的用户评分写接口返回 403
- 评分举报记录：`reports.target_type` 扩展支持 `rating`；登录用户可在店铺详情举报他人公开 `active` 评分（不能举报自己的评分）；管理后台举报管理支持按“评分”筛选，评分审核列表显示待处理举报数，评分详情展示举报记录（举报人 / 原因 / 状态 / 时间）；管理员隐藏 / 删除评分后相关待处理举报自动标记为 `resolved`

### 4. 自动榜单

- `rankings` 新增 `type`（`high_score / popular / recent_good / editor_pick / manual`）、`rule_config JSONB`、`calculation_note TEXT`
- 接口：公开 `GET /api/rankings`、`GET /api/rankings/:id`、`GET /api/rankings/:id/items`；管理端 `POST /api/admin/rankings`、`PATCH/PUT /api/admin/rankings/:id`、`GET /api/admin/rankings/:id/preview`、`POST /api/admin/rankings/:id/publish`、`POST /api/admin/rankings/:id/offline`
- 规则：高分榜按用户 active 评分均分（`minRatingCount` 过滤）；人气榜按收藏 × 权重 + 浏览 `shops.view_count` × 权重 + 评价数 × 权重；好评榜按近 `timeRangeDays` 天有效评分均分；编辑推荐榜按平台测评均分（与高分榜严格区分）；高分榜可选择计入平台测评并公开权重计算公式（`calculationNote / calculationRule`）；管理员可设置分类、时间范围、最少评分人数、榜单数量；不能新建手工榜、不能手动增删自动榜单条目或直接指定第一名（自动榜单 items 接口返回 400）；公开榜单只返回 `published` 店铺并实时重算，店铺下架后自动移除；完整规则见 [`docs/ranking.md`](ranking.md)

### 5. 帖子管理

- `posts.pin_expires_at` 支持置顶有效期，过期自动取消置顶
- 接口：`GET /api/admin/posts`、`PATCH /api/admin/posts/:id/hide`、`PATCH /api/admin/posts/:id/restore`、`DELETE /api/admin/posts/:id`、`POST/DELETE /api/admin/posts/:id/pin`、`POST/DELETE /api/admin/posts/:id/feature`（保留 `PATCH pin / feature` 兼容）
- 规则：置顶支持 `expiresAt / pinExpiresAt / expiresInHours / expiresInDays`；置顶帖子在社区首页优先展示并带置顶标识；隐藏或删除帖子自动取消置顶且不能再置顶；普通用户不能置顶 / 加精；所有操作写入 `admin_operation_logs`

## 三、数据库迁移 SQL 与备份

- 迁移文件：[`server/sql/migrations/20261229_v0_9_0_ratings_rankings.sql`](../server/sql/migrations/20261229_v0_9_0_ratings_rankings.sql)（单事务 `BEGIN … COMMIT`，可重复执行；仅新增表 / 列 / 索引 / 约束 / RLS，不删除、不覆盖现有店铺、榜单、账号、帖子、评论与评价数据）
- 同步文件：`server/sql/schema.sql`（全新环境直接执行，已含 v0.9.0 全部结构）
- 备份脚本：`server/scripts/backup-db.sh`（支持 `DATABASE_URL` 或 `PGHOST / PGPORT / PGUSER / PGDATABASE / PGPASSWORD`，输出 `server/backups/campus-food-before-migration-<时间>.dump`，`server/backups/` 已在 `.gitignore`）
- 新增表：`shop_ratings`、`admin_shop_ratings`、`shop_rating_audit`、`user_admin_status`、`admin_operation_logs`（新列 `admin_id / action / target_type / target_id / reason / created_at`）；增强列：`profiles.can_rate`、`profiles.last_login_at`、`shops.view_count`、`posts.pin_expires_at`、`rankings.type / rule_config / calculation_note`、`reviews.nickname DEFAULT ''`；新增触发器 `trg_profiles_role_guard` 保护 `profiles.role`
- **`shop_reviews` 冲突处理**：需求列出的 `shop_reviews` 与 v0.6 已有的店铺审核记录表同名；为不覆盖既有审核记录与数据，v0.9.0 不修改、不重建 `shop_reviews`，文字评价存放在 `shop_ratings.review`
- 本地验证：
  - `campus_food_v090_test`：旧版 schema + seed + 既有 profile / 店铺 / 旧榜单 / 帖子 / 评论 / 旧评价 / favorites 数据 → 先备份生成 dump（`server/backups/campus-food-before-migration-20261229-140211.dump`）→ 连续执行迁移两次成功 → 旧数据行数保持不变
  - `campus_food_v090_fresh`：全新库直接执行最新 `schema.sql` 成功
- 生产升级顺序：**先在 Supabase 备份（Dashboard 备份或 `pg_dump -Fc`）** → SQL Editor 执行 `20261229_v0_9_0_ratings_rankings.sql` → 再部署 v0.9.0 后端 → 管理后台与用户端重新构建部署

## 四、新增接口清单

- 公开评分：`GET /api/shops/:id/ratings`、`GET /api/shops/:id/rating-summary`、`GET /api/shops/:id/admin-rating`、`GET /api/rankings`、`GET /api/rankings/:id`、`GET /api/rankings/:id/items`
- 用户评分：`POST /api/shops/:id/ratings`、`PATCH /api/shops/:id/ratings`、`DELETE /api/shops/:id/ratings`
- 管理端平台测评：`GET/POST/PATCH/DELETE /api/admin/shops/:id/admin-rating`、`GET /api/admin/shops/:id/rating-audit`
- 管理端评分审核：`GET /api/admin/ratings`、`GET /api/admin/ratings/stats`、`GET /api/admin/ratings/:id`、`GET /api/admin/ratings/:id/audit`、`PATCH /api/admin/ratings/:id/hide`、`DELETE /api/admin/ratings/:id`、`PATCH /api/admin/ratings/:id/restore`、`PATCH /api/admin/users/:id/rating-permission`、`GET /api/admin/operation-logs`（别名 `/api/admin/logs`）
- 管理端榜单：`POST /api/admin/rankings`、`PATCH/PUT /api/admin/rankings/:id`、`GET /api/admin/rankings/:id/preview`、`POST /api/admin/rankings/:id/publish`、`POST /api/admin/rankings/:id/offline`
- 管理端帖子：`GET /api/admin/posts`、`PATCH /api/admin/posts/:id/hide`、`PATCH /api/admin/posts/:id/restore`、`DELETE /api/admin/posts/:id`、`POST/DELETE /api/admin/posts/:id/pin`、`POST/DELETE /api/admin/posts/:id/feature`
- 管理端用户管理：`GET /api/admin/users`、`GET /api/admin/users/:id`、`GET /api/admin/users/:id/posts|comments|ratings|reports|audit`、`PATCH /api/admin/users/:id/rating-permission|mute|unmute|ban|unban`
- 统一响应：`{ "code": 0, "message": "ok", "data": {} }`

## 五、榜单规则

完整规则见 [`docs/ranking.md`](ranking.md)：包含榜单类型（高分榜 / 人气榜 / 好评榜 / 编辑推荐榜 / 历史手工榜）、店铺状态与分类准入、`minRatingCount / limit / timeRangeDays` 筛选、各榜单计算公式、平台测评计入高分榜时的公开计算方式、并列排序、生命周期与管理者禁止事项。前端只能展示后端返回的 `rank / score / calculationNote`。

## 六、管理后台更新

- 新增：评分审核与评价管理（`/ratings`：评分统计卡、状态 / 关键词 / 店铺筛选、隐藏 / 删除二次确认 / 恢复、详情与审计抽屉、限制 / 恢复用户评分权限；无评分显示「暂无评分」）、平台测评（`/platform-ratings`：店铺列表、平台测评增改删 + 必填原因、全部测评列表）、用户管理（`/users`：列表搜索 / 状态与注册时间筛选、详情抽屉、帖子 / 评论 / 评分 / 举报 / 违规与操作日志 Tabs、禁止 / 恢复评分、禁言 / 解除、封禁 / 解除，全部必填原因）、操作日志（`/operation-logs`：合并评分审计与管理操作日志，兼容用户管理动作）
- 更新：榜单管理（`/rankings`、`/rankings/:id`）：类型列、创建 / 编辑规则（分类 ID / 数量 / 最少评分人数 / 时间范围 / 计入平台测评 / 权重 / 公开计算说明）、自动榜单预览与发布 / 下架；社区管理（`/moderation`）：隐藏、置顶有效期、取消置顶、加精；店铺管理移除评分输入并以「学生评分 / 暂无评分」展示；私信举报处理仅显示脱敏说明；数据概览新增评分与平台测评统计
- 保留：店铺审核、店铺管理、分类管理、社区统计、商家认领审核、管理员信息、退出登录、举报处理
- 普通用户不能进入管理后台；管理接口未登录 401、普通用户 403、管理员校验 `admin / super_admin`

## 七、RLS 配置

- 迁移与 `schema.sql` 均包含 v0.9.0 RLS 块（仅在 `anon / authenticated` 与 `auth.uid()` 存在时执行）：
  - `shop_ratings`：`anon` 仅可读 `status = 'active'` 且店铺 `published`、分类 `active` 的评分；`authenticated` 可读公开 active / 自己 / 管理员读全部；`INSERT` 强制 `user_id = auth.uid()`、`status = 'active'`、`hidden_reason = ''`、`handled_by / handled_at IS NULL`、`is_account_rating_allowed(auth.uid())` 且店铺公开；列级 `UPDATE(score, review, status, hidden_reason, handled_by, handled_at, updated_at)` + 自有 `UPDATE` 策略（`USING user_id = auth.uid() AND status = 'active'`，`WITH CHECK` 保持 active 且无处理字段）阻止普通用户改状态 / 原因；`DELETE` 仅本人 active；管理员 `is_admin()` 拥有 `ALL` 策略
  - `admin_shop_ratings`：公开可读公开店铺的平台测评；写操作仅管理员 `is_admin()` 策略
  - `shop_rating_audit` / `admin_operation_logs`：`anon` 无权限；`authenticated` 仅管理员 `is_admin()` 可读、可写
  - `user_admin_status`：本人或管理员可读；仅管理员 `is_admin()` 可写（普通用户无法自行解除禁言 / 封禁 / 恢复评分权限）
  - `profiles`：撤销 `UPDATE (can_rate)`、`UPDATE (role)`；触发器 `trg_profiles_role_guard` 阻止客户端修改角色，管理员角色只能由数据库配置
  - 写入策略：`posts / post_comments / post_likes / votes / vote_records / messages` 重建写入策略并要求 `is_account_write_allowed(auth.uid())`；`shop_ratings` 要求 `is_account_rating_allowed(auth.uid())`
  - `messages`：删除 `messages_admin_all` 策略，管理员无法通过 PostgREST 读取私信正文
  - `posts`：触发器 `trg_posts_moderation_guard`（`enforce_post_moderation_fields`）阻止非管理员通过 PostgREST 篡改 `is_pinned / is_featured / pin_expires_at / status`
- 验证：`server/scripts/rls-v0_9_0-test.py` 57 项断言通过；v0.8 RLS 回归 `server/scripts/rls-v0_8_0-test.py` 47 项通过

## 八、审计记录

- `shop_rating_audit`：用户提交 / 修改 / 删除评分（`operator_role = user`，`action = create / update / user_delete`）；管理员隐藏 / 删除 / 恢复评分（`action = hide / delete / restore`）；平台测评增改删（`action = admin_rating_create / update / delete`，`rating_id = NULL`）；均记录 `operator_id / operator_role / shop_id / rating_id / action / old_score / new_score / reason / created_at`
- `admin_operation_logs`（新列 `admin_id / action / target_type / target_id / reason / created_at`）：榜单创建 / 编辑 / 发布 / 下架、帖子删除 / 隐藏 / 恢复 / 置顶 / 取消置顶 / 加精 / 取消加精、用户评分权限限制 / 恢复、用户禁言 / 解除 / 封禁 / 解除封禁，记录操作管理员、对象类型与 ID、动作、原因与时间
- 管理后台「操作日志」页面合并展示两表（`GET /api/admin/operation-logs`），支持按动作 / 对象类型 / 关键词筛选与分页

## 九、测试与构建结果

- 验收脚本 `server/scripts/acceptance-v0_9_0.py`（89 项）：**89 项通过，0 失败**
  - 覆盖：游客浏览公开内容与游客写操作 401；登录显示账号昵称；发帖页无昵称输入框；前端 `author_name` 被忽略；不显示匿名用户；未设置昵称提示完善资料；修改昵称后新内容使用新昵称；无有效评分显示「暂无评分」且不显示 `0.0`；平台测评单独显示且不能代替用户评分；登录评分 / 重复评分被拒 / 修改自己的评分 / 不能修改他人评分 / 评分范围校验 / 提交修改隐藏恢复删除评价与统计更新；管理员平台测评设置 / 修改 / 删除且不能修改用户评分；普通用户不能设置平台测评 / 删除他人评分；管理员隐藏 / 删除 / 恢复恶意评分与审计；自动榜单生成 / 无评分与人数不足过滤 / 编辑推荐使用平台测评 / 计入综合分显示规则 / 店铺下架移除 / 管理员创建设置规则发布下架 / 不能指定第一名；帖子置顶 / 取消置顶 / 优先显示 / 过期 / 隐藏不能置顶 / 加精 / 隐藏 / 恢复 / 删除；管理员查看用户列表 / 搜索 / 用户帖子 / 评论 / 评分 / 举报；禁止与恢复评分、禁言 / 解除、封禁 / 解除；被禁言用户不能发帖 / 评论 / 评分；被封禁用户不能登录；普通用户不能访问用户管理 403、未登录 401；不显示手机号邮箱、不显示私信内容；现有数据保留；RLS；`web-view` / `127.0.0.1` / `localhost` / `41485` 扫描；后端 / 管理后台 / UniApp 构建；`/health`；`/api/shops`；`/api/rankings`
- RLS 专项 `server/scripts/rls-v0_9_0-test.py`：**57 项通过，0 失败**（含账号状态 / 禁言 / 评分权限 / 角色保护 / 管理员操作日志新结构）；v0.8 RLS 回归 **47 项通过**
- 构建：`server npm run build`、`admin npm run build`、`app npm run build:h5`、`app npm run build:app` 全部通过
- 本地 `GET /health` 返回 `{"status":"ok","service":"campus-food-map-server","version":"0.9.0",...}`；`/api/shops`、`/api/rankings` 统一响应正常

## 十、是否影响现有店铺和榜单

- 无影响：迁移仅新增表 / 列 / 索引 / 约束 / 策略，不修改旧数据；本地旧库迁移前后既有 profile / 店铺 / 旧榜单 / 帖子 / 评论 / 旧评价 / favorites 行数一致
- 既有 `manual` 榜单保留原条目与展示，新榜单默认 `high_score` 且禁止新建手工榜；公开店铺仍只返回 `published`，新店铺默认 `pending`；既有 `shop_reviews` 审核记录表与数据不覆盖

## 十一、红线与可行性结论

| 检查项 | 结论 |
|---|---|
| 是否发现 web-view | 未发现：应用源码与自建页面不含 `<web-view>` 标签；`app/dist` 中 `uni-web-view` 为 UniApp 运行时内置组件名称，非页面使用 |
| 是否发现 127.0.0.1 | 未发现：扫描 `app/src`、`admin/src`、`app/dist/build/{h5,app}`、`admin/dist` 无 `127.0.0.1` |
| 是否发现 localhost | 未作为接口地址：应用源码与构建产物无正式接口配置；`admin/dist` 第三方库（URL 校验正则 / 库默认值）字符串除外 |
| 是否发现 41485 | 未发现 |
| 是否可以部署 | **已部署（生产环境已升级到 v0.9.0 最新版）**：先备份 Supabase 生产库 → 执行 v0.8.0 与 v0.9.0 迁移 → Railway 部署最新后端 → Cloudflare Pages 部署最新管理后台与 H5，详见「十三、原生产环境升级记录（2026-12-29）」。三端构建、89 项验收、57 项 RLS 全部通过 |
| 是否可以进行 APK 打包 | 可以按 v0.9.0 资源打包：`manifest.json` 已为 `versionName v0.9.0` / `versionCode 900`，`app build:app` 通过；需在 HBuilderX 使用已部署 v0.9.0 的线上后端完成云打包（本环境未生成 APK） |
| 尚未完成的功能 | 第一版明确不做：评分评论回复、评价图片、榜单手动指定名次；APK 云打包未在本环境执行（缺少 HBuilderX 登录）；Trae 预览站点仍为上一轮构建，原生产站点已升级为最新 v0.9.0 |
| 当前版本 | **v0.9.0** |

## 十二、v0.9.0 部署记录（Trae 预览站点，上一轮构建）

- 部署平台：Trae 托管部署（FunctionWeb，Node.js 20），3 个站点均为「所有人可见（public）」，部署状态 `succeeded`
- **注意**：以下 3 个站点为修订版代码合入前的 v0.9.0 构建；本轮修订版（关闭匿名展示、暂无评分语义、`user_admin_status` 与后台用户管理、RLS 57 项）已通过本地验收与构建，但尚未重新上传部署，线上访问仍为旧版
- 访问地址：
  - 后端 API：<https://37snojigy2wjity9dao.traesite.cn>（`/health` 返回 `version: "0.9.0"`，`/api/shops`、`/api/rankings` 正常）
  - 管理后台：<https://37snojk2tiz4kjy6lwk.traesite.cn>（`/assets/*` 静态资源独立挂载）
  - 用户端 H5：<https://37snojmhswo7wu1tal3.traesite.cn>（已内联 v0.9.0 后端 API 地址，`/assets/*`、`/static/*` 独立挂载）
- 部署 ID：API `dep_6b3351ca7eef3d765e9623cc`；管理后台 `dep_6b3351da54984f78730093ee`；H5 `dep_6b3351e7c7a9c6f65760b575`
- 部署说明与限制（预览实例）：
  - 后端使用内嵌 PGlite（打包在 FunctionWeb 单进程内，启动时执行 `server/sql/schema.sql`），数据目录位于运行时临时目录，**容器重启或重新部署后数据可能重置**；本次实例初始化数据来自 v0.6 备份（9 家店铺、3 个榜单、10 个账号资料，含 super_admin 管理员资料），不包含 v0.7 之后新增的帖子 / 评论 / 评分数据
  - Auth 复用现有 Supabase Auth 项目（使用公开 anon key 与 JWKS 校验 token，未写入任何服务端密钥）；现有账号可直接登录，新注册账号会写入该 Supabase Auth 项目；预览库为独立数据副本，不触碰生产 v0.7.0（Railway / Cloudflare）数据库与站点
  - 管理后台与 H5 原构建产物文件数超过静态直传阈值，已按平台要求自动转换为 FunctionWeb（HTML 由函数服务，`/assets/`、`/static/` 静态资源独立挂载）
- 原生产环境随后已升级（2026-12-29），详见「十三、原生产环境升级记录」

## 十三、原生产环境升级记录（2026-12-29，v0.7.0 → v0.9.0 最新版）

- **数据库备份**：迁移前通过 Supabase Management API 导出生产库全部 `public` 表数据、`auth.users`、序列与结构元数据至 `server/backups/supabase-before-v0.9.0-20261229-160135.json`（已 gitignore，含敏感数据不提交）
- **生产数据库迁移**（Supabase 项目 `ewuemofxypdocauxgusx`，PostgreSQL 17）：
  1. 先执行 `20261229_v0_8_0_social_merchant.sql`（补齐 v0.8 社交 / 认领 / 通知 6 张表与 `reports` 扩展）
  2. 再执行 `20261229_v0_9_0_ratings_rankings.sql`（新增 `shop_ratings / admin_shop_ratings / shop_rating_audit / user_admin_status / admin_operation_logs` 与 RLS / 触发器）
  - 迁移后旧数据保留验证：`profiles 12 / shops 11 / rankings 1 / posts 1 / post_comments 1 / reviews 1` 与迁移前一致
- **后端（Railway）**：
  - 项目 `campus-food-map-api`，服务 `campus-food-map-api`，环境 `production`
  - 部署 ID：`7acf49dc-6f6f-47d5-88b7-382f6e696f86`，状态 `SUCCESS`
  - 验证 `GET /health` 返回 `{"status":"ok","service":"campus-food-map-server","version":"0.9.0",...}`
  - 验证 `GET /api/shops` 返回 `ratingSummary`（无评分 `averageScore: null / ratingCount: 0`）、`GET /api/shops/:id/rating-summary` 返回 `averageScore: null / user_rating: null`、`GET /api/shops/:id/admin-rating` 正常；`GET /api/admin/users` 未登录返回 `401`
- **管理后台（Cloudflare Pages）**：
  - 项目 `campus-food-map-admin`，构建时注入 `VITE_API_BASE_URL=https://campus-food-map-api-production.up.railway.app/api`、`VITE_USER_APP_URL=https://campus-food-map-h5.pages.dev`
  - 部署地址：<https://campus-food-map-admin.pages.dev>（本次部署预览 <https://4853dea3.campus-food-map-admin.pages.dev>）
  - 验证新构建资源 `assets/index-Dy8XI2Qv.js` 可访问，CORS 允许 `https://campus-food-map-admin.pages.dev`
- **用户端 H5（Cloudflare Pages）**：
  - 项目 `campus-food-map-h5`，构建时注入 `VITE_API_BASE_URL=https://campus-food-map-api-production.up.railway.app/api`
  - 部署地址：<https://campus-food-map-h5.pages.dev>（本次部署预览 <https://3233fce3.campus-food-map-h5.pages.dev>）
  - 验证新构建资源 `assets/index-CY8K1BOR.js` 可访问，CORS 允许 `https://campus-food-map-h5.pages.dev`
- **访问入口（当前生产）**：
  - 用户端 H5：<https://campus-food-map-h5.pages.dev>
  - 管理后台：<https://campus-food-map-admin.pages.dev>
  - 后端 API：<https://campus-food-map-api-production.up.railway.app>（`/health` 为 `0.9.0`）
- 未提交 `.env` 或真实密钥；`server/.env`、`admin/.env`、`app/.env.development`、`server/backups/` 均被 gitignore 忽略
- APK 云打包仍需在 HBuilderX 使用已部署的 HTTPS 后端地址完成（本环境未生成 APK）

---

## 十九、2026-12-29 功能聚合与消息提醒增量（v0.9.0）

- **代码提交**：`4b75efd`（已推送 `origin/main`）
- **数据库迁移**：`server/sql/migrations/20261229_v0_9_0_notifications_realtime.sql`
  - 迁移前已通过临时只读管理端点在 Railway 容器内导出完整生产数据备份：`server/backups/prod-supabase-before-notifications-20261229-185525.json`（31,650 bytes，含全部 30 张 public 表、`auth.users` 12 行与序列值；备份目录被 `.gitignore` 忽略，未提交）
  - 迁移前基线：`shops=11、categories=9、rankings=1、profiles=12、posts=1、post_comments=1、shop_ratings=1、messages=5、conversations=2、notifications=0`
  - 迁移后逐表计数完全一致（差异 0 行），新增 `notification_settings`、`announcements` 表与 `notifications.event_key / related_uuid / extra / read_at` 列；RLS 已验证：管理员无 `messages / conversations / conversation_participants` 读取策略，普通用户通知与通知设置仅本人可访问
  - 临时维护端点与临时 `MAINTENANCE_TOKEN` 环境变量已删除并重新部署干净后端（`/api/maintenance/*` 返回 404）
- **后端部署**：Railway `campus-food-map-api` / production（清理后部署 ID `93f4d573-ce14-43ed-b1bd-5ea2a5741df5`）
  - `GET /health` → `200 {"status":"ok","version":"0.9.0"}`
  - `GET /api/notifications`（未登录）→ `401`
  - `GET /api/conversations`（未登录）→ `401`
- **前端部署**：Cloudflare Pages
  - H5：<https://campus-food-map-h5.pages.dev>（本次部署别名 <https://b7cb4248.campus-food-map-h5.pages.dev>）
  - 管理后台：<https://campus-food-map-admin.pages.dev>（本次部署别名 <https://eb1b86c6.campus-food-map-admin.pages.dev>）
  - 构建环境：`VITE_API_BASE_URL=https://campus-food-map-api-production.up.railway.app/api`、`VITE_USER_APP_URL=https://campus-food-map-h5.pages.dev`
- **验收结果**：
  - `server/scripts/acceptance-v0_9_0-messages.py`：37 / 37 项通过（含 SSE 实时通知、99+ 角标逻辑、事件去重、禁言 / 封禁、管理员不可查看私信、RLS、数据保留、红线扫描与三端构建）
  - `server/scripts/rls-v0_9_0-messages-test.py`：23 / 23 项通过
  - 三端构建通过；源码与构建产物扫描未发现 `<web-view>`、`127.0.0.1`、`localhost`、`41485`
- **未完成 / 限制**：第一版私信仅支持文本；APK 仍需在 HBuilderX 使用线上 HTTPS 后端云打包；本环境到 Supabase 5432 端口被网络阻断，故备份在 Railway 容器内通过生产 `DATABASE_URL` 完成（数据已落地本地备份文件）
