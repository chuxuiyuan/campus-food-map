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
- 新增表：`shop_ratings`、`admin_shop_ratings`、`shop_rating_audit`、`admin_operation_logs`；增强列：`profiles.can_rate`、`shops.view_count`、`posts.pin_expires_at`、`rankings.type / rule_config / calculation_note`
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
- 统一响应：`{ "code": 0, "message": "ok", "data": {} }`

## 五、榜单规则

完整规则见 [`docs/ranking.md`](ranking.md)：包含榜单类型（高分榜 / 人气榜 / 好评榜 / 编辑推荐榜 / 历史手工榜）、店铺状态与分类准入、`minRatingCount / limit / timeRangeDays` 筛选、各榜单计算公式、平台测评计入高分榜时的公开计算方式、并列排序、生命周期与管理者禁止事项。前端只能展示后端返回的 `rank / score / calculationNote`。

## 六、管理后台更新

- 新增：评分审核与评价管理（`/ratings`：评分统计卡、状态 / 关键词 / 店铺筛选、隐藏 / 删除二次确认 / 恢复、详情与审计抽屉、限制 / 恢复用户评分权限）、平台测评（`/platform-ratings`：店铺列表、平台测评增改删 + 必填原因、全部测评列表）、操作日志（`/operation-logs`：合并评分审计与管理操作日志）
- 更新：榜单管理（`/rankings`、`/rankings/:id`）：类型列、创建 / 编辑规则（分类 ID / 数量 / 最少评分人数 / 时间范围 / 计入平台测评 / 权重 / 公开计算说明）、自动榜单预览与发布 / 下架；社区管理（`/moderation`）：隐藏、置顶有效期、取消置顶、加精；数据概览新增评分与平台测评统计
- 保留：店铺审核、店铺管理、分类管理、社区统计、商家认领审核、管理员信息、退出登录、举报处理
- 普通用户不能进入管理后台；管理接口未登录 401、普通用户 403、管理员校验 `admin / super_admin`

## 七、RLS 配置

- 迁移与 `schema.sql` 均包含 v0.9.0 RLS 块（仅在 `anon / authenticated` 与 `auth.uid()` 存在时执行）：
  - `shop_ratings`：`anon` 仅可读 `status = 'active'` 且店铺 `published`、分类 `active` 的评分；`authenticated` 可读公开 active / 自己 / 管理员读全部；`INSERT` 强制 `user_id = auth.uid()`、`status = 'active'`、`hidden_reason = ''`、`handled_by / handled_at IS NULL`、`profiles.can_rate = TRUE` 且店铺公开；列级 `UPDATE(score, review, status, hidden_reason, handled_by, handled_at, updated_at)` + 自有 `UPDATE` 策略（`USING user_id = auth.uid() AND status = 'active'`，`WITH CHECK` 保持 active 且无处理字段）阻止普通用户改状态 / 原因；`DELETE` 仅本人 active；管理员 `is_admin()` 拥有 `ALL` 策略
  - `admin_shop_ratings`：公开可读公开店铺的平台测评；写操作仅管理员 `is_admin()` 策略
  - `shop_rating_audit` / `admin_operation_logs`：`anon` 无权限；`authenticated` 仅管理员 `is_admin()` 可读、可写
  - `profiles`：撤销 `UPDATE (can_rate)`，普通用户不能修改评分权限
  - `posts`：触发器 `trg_posts_moderation_guard`（`enforce_post_moderation_fields`）阻止非管理员通过 PostgREST 篡改 `is_pinned / is_featured / pin_expires_at / status`
- 验证：`server/scripts/rls-v0_9_0-test.py` 43 项断言通过；v0.8 RLS 回归 `server/scripts/rls-v0_8_0-test.py` 47 项通过

## 八、审计记录

- `shop_rating_audit`：用户提交 / 修改 / 删除评分（`operator_role = user`，`action = create / update / user_delete`）；管理员隐藏 / 删除 / 恢复评分（`action = hide / delete / restore`）；平台测评增改删（`action = admin_rating_create / update / delete`，`rating_id = NULL`）；均记录 `operator_id / operator_role / shop_id / rating_id / action / old_score / new_score / reason / created_at`
- `admin_operation_logs`：榜单创建 / 编辑 / 发布 / 下架、帖子删除 / 隐藏 / 恢复 / 置顶 / 取消置顶 / 加精 / 取消加精、用户评分权限限制 / 恢复，记录操作人、对象类型与 ID、动作、原因、补充信息与时间
- 管理后台「操作日志」页面合并展示两表，支持按动作 / 对象类型 / 关键词筛选与分页

## 九、测试与构建结果

- 验收脚本 `server/scripts/acceptance-v0_9_0.py`（61 项）：**61 项通过，0 失败**
  - 覆盖：游客查看店铺 / 评分 / 评价 / 平台测评与榜单；游客不能评分；登录评分；重复评分被拒；修改 / 删除自己的评分；不能修改他人评分；评分范围与半星校验；提交 / 修改 / 删除文字评价；管理员隐藏 / 恢复 / 删除评价；平均分 / 评分人数 / 星级分布更新；管理员平台测评设置 / 修改 / 删除；管理员不能修改用户评分；普通用户不能设置平台测评 / 删除他人评分；审计记录保存；高分榜自动生成与评分人数不足过滤；编辑推荐使用平台测评；平台测评计入时显示计算规则；店铺下架后从榜单移除；管理员创建 / 设置规则 / 发布 / 下架榜单；管理员不能指定第一名；帖子置顶 / 取消置顶 / 优先显示 / 置顶过期 / 隐藏帖子不能置顶 / 加精 / 隐藏 / 恢复 / 删除；权限 47–49；现有数据检查；RLS；`web-view` / `127.0.0.1` / `localhost` / `41485` 扫描；三端构建；`/health`；`/api/shops`；`/api/rankings`
- RLS 专项 `server/scripts/rls-v0_9_0-test.py`：**43 项通过，0 失败**；v0.8 RLS 回归 **47 项通过**
- 构建：`server npm run build`、`admin npm run build`、`app npm run build:h5`、`app npm run build:app` 全部通过
- 本地 `GET /health` 返回 `{"status":"ok","version":"0.9.0",...}`；`/api/shops`、`/api/rankings` 统一响应正常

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
| 是否可以部署 | **已部署**：通过 Trae 托管部署 3 个站点（API / 管理后台 / H5），均在线且可公开访问，详见「十二、v0.9.0 部署记录」。原 Railway / Cloudflare 生产（v0.7.0）未改动；如需升级该生产环境，仍须先备份生产库 → 执行 `20261229_v0_9_0_ratings_rankings.sql` → 重新部署后端与前端 |
| 是否可以进行 APK 打包 | 可以按 v0.9.0 资源打包：`manifest.json` 已为 `versionName v0.9.0` / `versionCode 900`，`app build:app` 通过；需在 HBuilderX 使用已部署 v0.9.0 的线上后端完成云打包（本环境未生成 APK） |
| 尚未完成的功能 | 第一版明确不做：评分评论回复、评价图片、榜单手动指定名次；生产部署与 APK 云打包未在本环境执行（缺少生产凭据与 HBuilderX 登录） |
| 当前版本 | **v0.9.0** |

## 十二、v0.9.0 部署记录

- 部署平台：Trae 托管部署（FunctionWeb，Node.js 20），3 个站点均为「所有人可见（public）」，部署状态 `succeeded`
- 访问地址：
  - 后端 API：<https://37snojigy2wjity9dao.traesite.cn>（`/health` 返回 `version: "0.9.0"`，`/api/shops`、`/api/rankings` 正常）
  - 管理后台：<https://37snojk2tiz4kjy6lwk.traesite.cn>（`/assets/*` 静态资源独立挂载）
  - 用户端 H5：<https://37snojmhswo7wu1tal3.traesite.cn>（已内联 v0.9.0 后端 API 地址，`/assets/*`、`/static/*` 独立挂载）
- 部署 ID：API `dep_6b3351ca7eef3d765e9623cc`；管理后台 `dep_6b3351da54984f78730093ee`；H5 `dep_6b3351e7c7a9c6f65760b575`
- 部署说明与限制（预览实例）：
  - 后端使用内嵌 PGlite（打包在 FunctionWeb 单进程内，启动时执行 `server/sql/schema.sql`），数据目录位于运行时临时目录，**容器重启或重新部署后数据可能重置**；本次实例初始化数据来自 v0.6 备份（9 家店铺、3 个榜单、10 个账号资料，含 super_admin 管理员资料），不包含 v0.7 之后新增的帖子 / 评论 / 评分数据
  - Auth 复用现有 Supabase Auth 项目（使用公开 anon key 与 JWKS 校验 token，未写入任何服务端密钥）；现有账号可直接登录，新注册账号会写入该 Supabase Auth 项目；预览库为独立数据副本，不触碰生产 v0.7.0（Railway / Cloudflare）数据库与站点
  - 管理后台与 H5 原构建产物文件数超过静态直传阈值，已按平台要求自动转换为 FunctionWeb（HTML 由函数服务，`/assets/`、`/static/` 静态资源独立挂载）
- 原生产环境检查：`https://campus-food-map-api-production.up.railway.app/health` 仍返回 `{"status":"ok","version":"0.7.0"}`；`*.pages.dev` 均 `200`，未做任何改动
- 未提交 `.env` 或真实密钥；`server/.env`、`admin/.env`、`app/.env.development`、`server/backups/` 均被 gitignore 忽略
- APK 云打包仍需在 HBuilderX 使用已部署的 HTTPS 后端地址完成（本环境未生成 APK）
