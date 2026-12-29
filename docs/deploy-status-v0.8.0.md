# 校园食集（Campus Eats） v0.8.0 交付与部署说明

> 日期：2026-12-29　|　当前版本：`v0.8.0`（`versionName v0.8.0` / `versionCode 800`）
> 版本说明：原计划 v0.8 功能已经实现；原计划 v0.9 功能并入 **v0.8.0**，不再将以下功能标记为 v0.9，当前目标版本统一为 `v0.8.0`。

## 一、v0.7 已有功能（保留验证）

- 登录优先启动（`pages.json` 首项 `pages/login/index`：登录 / 注册 / 游客登录，已登录自动进首页）
- 店铺目录、分类、搜索、排序、收藏、随机推荐、JSON 导入导出、离线缓存
- 店铺审核状态机（`pending / published / rejected / offline`）与来源区分（`admin / user`）
- 榜单管理（`draft / published / offline`）与公开只读榜单（只含 `published` 店铺）
- 店铺评价（`published / hidden`）、店铺人气投票（`shop_votes`）
- Supabase Auth 云端账号（邮箱密码、`profiles.role`、管理员不开放注册）、我的提交、云端收藏 `favorites`
- 社区帖子 / 评论 / 点赞 / 举报 / 我的帖子、帖子投票 `votes / vote_options / vote_records`、发帖昵称来自 `profiles.nickname`（忽略前端 `author_name`）
- 管理后台：店铺审核、店铺管理、榜单管理、评价与投票、社区管理（帖子 / 评论 / 举报）、分类管理、数据与备份、管理员信息、修改密码、退出登录

## 二、v0.8 原计划功能完成情况

| 功能 | 基线状态 | v0.8.0 处理 |
|---|---|---|
| 社区帖子图片 | 未实现 | 已实现：`posts.images TEXT[]`（最多 9 张公开上传 URL）、发帖 / 编辑上传与删除、列表 / 详情九宫格与预览 |
| 举报处理 | 已有（帖子 / 评论） | 验证并扩展：支持私信举报 `targetType=message`（仅会话参与者可举报），管理后台举报处理展示被举报私信内容并可删除违规私信 |
| 站内通知 | 未实现 | 已实现：`notifications` 表、`/api/notifications` 接口、通知页与未读数；新帖粉丝通知、认领审核结果通知 |
| 社区分类 | 未实现（仅展示） | 已实现：`posts.category`（`food / shop / help`）、公开列表筛选、发帖 / 编辑选择、社区首页分类 Tab |
| 个人主页 | 未实现 | 已实现：`GET /api/users/:id` 公开主页（关注数 / 粉丝数 / 帖子数 / `isFollowing`）、`pages/user/profile` |
| 收藏 | 已有（店铺云端收藏） | 验证保留：`favorites`（店铺收藏）保持原逻辑；帖子浏览 / 收藏沿用客户端本地状态，不改接口 |
| 投票 | 已有（帖子投票） | 验证保留：`votes / vote_options / vote_records` 同一用户仅一次，未改动数据结构 |
| 帖子置顶 | 未实现 | 已实现：`posts.is_pinned`、公开列表置顶优先、管理后台置顶 / 取消置顶 |
| 帖子加精 | 未实现 | 已实现：`posts.is_featured`、列表 / 详情「加精」标记、管理后台加精 / 取消加精 |
| 管理后台统计 | 基础统计已有 | 扩展：`GET /api/admin/dashboard` 新增帖子 / 评论 / 用户 / 关注 / 待处理认领 / 已认证商家 / 会话 / 消息统计，Dashboard 新增统计区 |

> 说明：仓库基线实际为 v0.7.0（无 git tag、无 v0.8 / v0.9 代码痕迹）；上述“原计划 v0.9 功能”已全部在本次实现并统一归入 v0.8.0。

## 三、本次新增功能

### 1. 私信

- 表：`conversations`、`conversation_participants`（PK `(conversation_id, user_id)` + 触发器限制最多 2 人 + 索引）、`messages`（`sender_id` 关联 `profiles` / `auth.users`，`content` 非空且 ≤ 2000，`is_read`）
- 接口：`GET /api/conversations`、`POST /api/conversations`、`GET /api/conversations/:id/messages`、`POST /api/conversations/:id/messages`、`PATCH /api/messages/:id/read`
- 规则：仅登录可用；只能访问自己参与的会话与消息；会话列表含对方昵称、最后消息、时间、未读数；支持历史消息、文本发送、标记已读；禁止向自己发送；`sender_id` 由后端按登录用户生成（前端传入忽略）；接收者必须为已存在普通用户或管理员；第一版不做语音 / 视频 / 文件传输；管理员仅能在举报处理中查看被举报私信，普通用户不能查看他人私信；违规内容走举报流程

### 2. 关注

- 表：`user_follows`（`follower_id / following_id` 关联 `profiles` / `auth.users`、`UNIQUE (follower_id, following_id)`、`CHECK (follower_id <> following_id)`）
- 接口：`POST /api/users/:id/follow`、`DELETE /api/users/:id/follow`、`GET /api/users/:id/following`、`GET /api/users/:id/followers`、`GET /api/users/:id/posts`、`GET /api/users/:id`
- 功能：登录关注 / 取消关注、禁止关注自己、后端校验；个人主页显示关注数与粉丝数；关注 / 粉丝列表；社区首页「关注」内容流（`GET /api/posts?feed=following`，需登录）；新帖发布后向粉丝生成站内通知；第一版不做关注审核；管理接口 `GET /api/admin/follows` 校验管理员

### 3. 商家认领

- 表：`shop_claims`（`id / shop_id / applicant_id / contact / reason / status / review_note / reviewed_by / reviewed_at / created_at / updated_at`；状态 `pending / approved / rejected / revoked`；`uq_shop_claims_one_approved` 每店一个 `approved`；`uq_shop_claims_active_applicant` 同用户同店不重复有效申请；`has_approved_shop_claim(INT)` SECURITY DEFINER）
- 接口：`POST /api/shop-claims`、`GET /api/shop-claims/mine`、`PATCH /api/shops/:id`（商家维护基础信息）、管理端 `GET /api/admin/shop-claims`、`PATCH /api/admin/shop-claims/:id/approve|reject|revoke`
- 规则：登录用户选择已有已上架店铺提交，状态固定 `pending`；`applicant_id` 由后端按登录用户生成（前端 `user_id` 等忽略）；每个店铺只能有一个有效认领者，同一用户可申请多个店铺；通过后绑定申请人账号并通知；驳回必须填写原因并通知；解除认领通知申请人；已认领店铺公开显示「已认证商家」（`isVerifiedMerchant`）；商家仅可维护店铺基础信息，不能修改公开状态 / 分类、不能审核其他店铺、不能访问管理后台；不得覆盖原有店铺数据

### 4. 社区与管理后台增强

- 帖子图片 / 分类 / 置顶 / 加精；公开列表 `category / sort / feed` 参数；管理端 `PATCH /api/admin/posts/:id/pin|feature`
- 管理后台新增页面：「私信举报」`/message-reports`、「商家认领」`/shop-claims`、「关注关系」`/follows`；社区管理增加置顶 / 加精；Dashboard 新增社区 / 关注 / 商家统计
- 保留：店铺审核、店铺管理、榜单管理、帖子管理、评论管理、举报管理、分类管理、社区统计、管理员信息、退出登录

## 四、数据库迁移 SQL 与备份

- 迁移文件：[`server/sql/migrations/20261229_v0_8_0_social_merchant.sql`](../server/sql/migrations/20261229_v0_8_0_social_merchant.sql)（单事务 `BEGIN … COMMIT`，可重复执行；仅新增表 / 列 / 索引 / 约束 / 策略，不删除旧数据）
- 同步文件：`server/sql/schema.sql`（全新环境直接执行，已含 v0.8.0 全部结构）
- 备份脚本：`server/scripts/backup-db.sh`（支持 `DATABASE_URL` 或 `PGHOST / PGPORT / PGUSER / PGDATABASE / PGPASSWORD`，输出 `server/backups/campus-food-before-migration-<时间>.dump`，`server/backups/` 已在 `.gitignore`）
- 本地验证：
  - `campus_food_v080_test`：旧版 schema + seed + 既有店铺 / 榜单 / 帖子 / 评论数据 → 先备份生成 dump → 连续执行迁移两次成功 → 旧数据行数 1/1/1/1 保持不变
  - `campus_food_v080_fresh`：全新库直接执行最新 `schema.sql` 成功
- 生产升级顺序：**先在 Supabase 备份（Dashboard 备份或 `pg_dump -Fc`）** → SQL Editor 执行迁移文件 → 再部署 v0.8.0 后端 → 管理后台与用户端重新构建部署

## 五、新增接口清单

- 私信：`GET /api/conversations`、`POST /api/conversations`、`GET /api/conversations/:id/messages`、`POST /api/conversations/:id/messages`、`PATCH /api/messages/:id/read`
- 关注与主页：`POST /api/users/:id/follow`、`DELETE /api/users/:id/follow`、`GET /api/users/:id/following`、`GET /api/users/:id/followers`、`GET /api/users/:id/posts`、`GET /api/users/:id`
- 通知：`GET /api/notifications`、`PATCH /api/notifications/:id/read`、`PATCH /api/notifications/read-all`
- 商家认领：`POST /api/shop-claims`、`GET /api/shop-claims/mine`、`PATCH /api/shops/:id`
- 管理端：`GET /api/admin/shop-claims`、`PATCH /api/admin/shop-claims/:id/approve`、`PATCH /api/admin/shop-claims/:id/reject`、`PATCH /api/admin/shop-claims/:id/revoke`、`GET /api/admin/follows`、`DELETE /api/admin/messages/:id`、`PATCH /api/admin/posts/:id/pin`、`PATCH /api/admin/posts/:id/feature`
- 扩展：`GET /api/posts` 支持 `category / sort / feed`，帖子响应含 `images / category / isPinned / isFeatured`；`POST /api/reports` 支持 `targetType=message`；`GET /api/admin/dashboard` 新增多项统计；公开店铺响应新增 `isVerifiedMerchant`
- 统一响应：`{ "code": 0, "message": "ok", "data": {} }`

## 六、管理后台更新

- 新增：私信举报管理（`/message-reports`）、商家认领审核 / 已认证商家管理 / 解除认领 / 商家信息查看（`/shop-claims`）、关注关系查看（`/follows`）
- 更新：社区管理帖子置顶 / 加精、举报对象筛选「私信」与私信内容展示 / 删除违规私信；数据概览新增「社区、关注与商家」统计区
- 保留：店铺审核、店铺管理、榜单管理、帖子管理、评论管理、举报管理、分类管理、管理员信息、退出登录
- 普通用户不能进入管理后台；管理接口未登录 401、普通用户 403、管理员校验 `admin / super_admin`

## 七、RLS 配置

- 迁移与 `schema.sql` 均包含 RLS 块（仅在 `anon / authenticated` 与 `auth.uid()` 存在时执行）：
  - `conversations / conversation_participants / messages`：`anon` 无权限；`authenticated` 仅可读自己参与的会话 / 参与者 / 消息；消息 INSERT 强制 `sender_id = auth.uid()` 且为会话参与者；仅允许 `UPDATE messages.is_read` 与 `conversation_participants.last_read_at`；不可篡改消息正文；管理员 `is_admin()` 策略
  - `user_follows`：`SELECT` 公开（`anon / authenticated`），`INSERT / DELETE` 仅限本人（`follower_id = auth.uid()` 且非自关注），管理员策略
  - `shop_claims`：`anon` 无权限；普通用户仅可读本人申请、仅可插入 `applicant_id = auth.uid()` / `status='pending'` / 店铺 `published` 且无 approved 认领的申请；管理员可读全部与审核
  - `notifications`：`anon` 无权限；仅可读与标记本人（`UPDATE(is_read)`）；管理员策略
  - `reports`：`target_type='message'` 仅允许该消息所在会话参与者提交
- 验证：`server/scripts/rls-v0_8_0-test.py` 47 项断言通过

## 八、测试与构建结果

- 验收脚本 `server/scripts/acceptance-v0_8_0.py`（39 项 / 40 条检查）：**40 项通过，0 失败**
  - 覆盖：游客浏览公开内容；游客不能私信 / 关注 / 提交认领；创建会话；禁止自聊；发送文本；会话列表；历史消息；标记已读；私信隔离；关注 / 取关；禁止自关注；关注列表；粉丝列表；关注内容流；发帖通知粉丝；提交认领；重复认领校验；管理员通过 / 驳回 / 解除；商家维护基础信息；商家不能审核；商家不能访问管理后台；审核结果通知；现有帖子评论与店铺榜单检查；RLS；web-view / 127.0.0.1 / localhost / 41485 扫描；三端构建；`/health`；`/api/shops`
- RLS 专项 `server/scripts/rls-v0_8_0-test.py`：**47 项通过**
- 构建：`server npm run build`、`admin npm run build`、`app npm run build:h5`、`app npm run build:app` 全部通过
- 现有数据：既有店铺、榜单、账号、帖子与评论数据未被删除或覆盖；普通发布接口仍只返回 `published`，新店铺默认 `pending`，榜单只能添加 `published` 店铺

## 九、红线与可行性结论

| 检查项 | 结论 |
|---|---|
| 是否发现 web-view | 未发现（`app/src`、`admin/src`、H5 / App 构建产物与管理后台产物不含 `<web-view>`） |
| 是否发现 127.0.0.1 | 应用源码与构建产物未将其作为正式接口地址；`server/src` 既有本地开发校验 / 默认值与 `admin/dist` 第三方库字符串除外（未新增、未用于生产接口） |
| 是否发现 localhost | 同上：应用源码与构建产物未作为正式接口地址；`server/src` 既有本地开发默认值 / 校验与 `admin/dist` 第三方库（axios 等 vendor）字符串除外 |
| 是否发现 41485 | 未发现 |
| 是否影响现有店铺和榜单 | 无影响：迁移仅新增列 / 表且不修改旧数据；公开接口过滤与榜单规则保持不变；本地旧数据迁移前后行数一致 |
| 是否可以部署 | 可以：先备份数据库 → 执行 `20261229_v0_8_0_social_merchant.sql` → 部署后端（`npm run build` 产物）→ 重新构建部署管理后台与 H5（生产使用 HTTPS 地址）；本次未执行任何生产部署 |
| 是否可以进行 APK 打包 | 可以按 v0.8.0 资源打包：`manifest.json` 已为 `versionName v0.8.0` / `versionCode 800`，`app build:app` 通过；需在 HBuilderX 使用云端「已部署 v0.8.0 线上后端」完成云打包（本环境未生成 APK） |
| 尚未完成的功能 | 第一版明确不做的：私信语音 / 视频 / 文件传输、关注审核；另外评论编辑接口、帖子收藏与浏览量后端持久化沿用现状未新增；生产部署与 APK 云打包未在本环境执行 |
| 当前版本 | **v0.8.0** |
