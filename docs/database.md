# 校园食集（Campus Eats） · 数据库设计（v0.9.0，PostgreSQL）

> 技术栈：PostgreSQL 14+（本地 16 / Supabase 17）+ TypeORM 0.3（NestJS 11）
> 范围（v0.9.0）：在 v0.8.0（用户资料 `profiles`、分类、店铺、菜品、榜单与条目、评价、店铺人气投票 `shop_votes`、审核记录 `shop_reviews`、云端收藏 `favorites`、社区 `posts / post_comments / post_likes / votes / vote_options / vote_records / reports`、私信 `conversations / conversation_participants / messages`、关注 `user_follows`、商家认领 `shop_claims`、站内通知 `notifications`）基础上，新增 v0.9.0 的用户评分 `shop_ratings`、管理员平台测评 `admin_shop_ratings`、评分审计 `shop_rating_audit`、用户账号状态 `user_admin_status`、管理操作日志 `admin_operation_logs`，并为 `profiles` 增加 `can_rate`、`last_login_at`、`shops` 增加 `view_count`、`posts` 增加 `pin_expires_at`、`rankings` 增加 `type / rule_config / calculation_note`；既有 `shop_reviews` 为 v0.6 店铺审核记录表，保持原数据不覆盖，v0.9 文字评价存放在 `shop_ratings.review`；历史 `admins` 表保留但 v0.6 起不再用于登录。
> 生产环境 `synchronize` 固定为 `false`，表结构由 `server/sql/schema.sql` 或迁移 SQL 维护。

## 一、实体关系

```text
auth.users 1 ──── 1 profiles    # Supabase Auth 用户；注册触发器自动创建 profiles，角色默认 user（v0.6.0）
profiles   1 ──── N shops      # shops.submitted_by / reviewed_by → profiles.id（ON DELETE SET NULL）
categories 1 ──── N shops      # 分类禁用（inactive）后用户端不再返回该分类店铺
shops      1 ──── N dishes     # 菜品随店铺删除级联
rankings   1 ──── N ranking_items N ──── 1 shops   # 榜单条目随榜单或店铺删除级联
shops      1 ──── N reviews    # 店铺评价随店铺删除级联（v0.4.0）
shops      1 ──── N shop_votes  # 店铺人气投票随店铺删除级联（v0.4.0 建为 votes，v0.7.0 重命名保留数据；每设备每店每日 1 票）
shops      1 ──── N shop_reviews   # 店铺审核记录（approved / rejected + 原因 + 审核人，v0.6.0）
profiles   1 ──── N favorites  # 用户云端收藏（user_id + shop_id 唯一，随用户或店铺删除级联，v0.6.0）
profiles/auth.users 1 ──── N posts  # 帖子作者（user_id / author_id 关联 profiles 与 auth.users；author_name 后端按 profiles.nickname 写入，v0.7.0）
posts      1 ──── N post_comments   # 评论随帖子删除级联；post_comments.parent_id 可选自关联（第一版不做多层评论）
posts      1 ──── N post_likes      # 点赞（user_id + post_id 唯一，随帖子或用户删除级联）
posts      0/1 ──── N votes         # 帖子投票（votes.post_id 可空，供帖子内投票或独立投票）
votes      1 ──── N vote_options    # 投票选项随投票删除级联
votes      1 ──── N vote_records    # 投票记录，user_id + vote_id 唯一（同一用户同一投票只能投一次）
profiles   1 ──── N reports         # 举报人 / 处理人；target_type + target_id 指向 post / comment / message（多态，v0.8.0 新增 message）
admins                         # 历史管理账号表（v0.6 起废弃，不再用于登录，保留历史数据）
conversations 1 ──── N conversation_participants N ──── 1 profiles  # 私信会话（最多 2 名参与者，PK(conversation_id, user_id)，v0.8.0）
conversations 1 ──── N messages    # 私信消息（sender_id → profiles / auth.users，v0.8.0）
profiles   1 ──── N user_follows  # 关注关系（UNIQUE(follower_id, following_id)、CHECK follower_id <> following_id，v0.8.0）
shops      1 ──── N shop_claims   # 商家认领申请（pending / approved / rejected / revoked；每店仅一个 approved，v0.8.0）
profiles   1 ──── N shop_claims   # 申请人 applicant_id / 审核人 reviewed_by（v0.8.0）
profiles   1 ──── N notifications # 站内通知（新帖粉丝通知、认领审核结果等，v0.8.0）
shops      1 ──── N shop_ratings        # 用户评分与评价（UNIQUE(shop_id, user_id)、score 1–5、status active/hidden/deleted，v0.9.0；后端接口仅接受 1–5 整数）
profiles   1 ──── N shop_ratings        # 评分用户 user_id / 处理管理员 handled_by（v0.9.0）
shops      1 ──── N admin_shop_ratings  # 管理员平台测评（UNIQUE(shop_id, admin_id)，与用户评分分开存储，v0.9.0）
profiles   1 ──── N admin_shop_ratings  # 测评管理员 admin_id（v0.9.0）
shops      1 ──── N shop_rating_audit   # 评分审计（用户评分 / 平台测评 / 审核操作；rating_id 可空，v0.9.0）
profiles   1 ──── N shop_rating_audit   # 操作人 operator_id / operator_role（v0.9.0）
profiles   1 ──── N admin_operation_logs # 管理操作日志（admin_id / action / target_type / target_id / reason，v0.9.0）
profiles   1 ──── 1 user_admin_status    # 账号状态与评分权限（status active/muted/banned、rating_allowed、muted_until、reason、updated_by，v0.9.0）
```

## 二、表结构

### 1. `admins` 管理员

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `username` | `VARCHAR(50)` | NOT NULL, UNIQUE | 登录账号 |
| `password_hash` | `VARCHAR(255)` | NOT NULL | bcrypt 哈希（cost 10），任何接口不返回 |
| `role` | `VARCHAR(20)` | NOT NULL, DEFAULT `'admin'` | `admin` / `super_admin` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间 |

### 2. `categories` 分类

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `name` | `VARCHAR(50)` | NOT NULL, UNIQUE | 分类名称 |
| `icon` | `VARCHAR(255)` | DEFAULT `''` | 图标名/地址，可选 |
| `sort` | `INT` | NOT NULL, DEFAULT `0` | 升序展示 |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'active'` | `active` / `inactive` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间 |

- 种子分类（8 个）：快餐、面食、小吃、奶茶饮品、烧烤、早餐、夜宵、其他（`sort` 1–8）。
- 删除约束：分类下存在店铺时禁止删除（API 返回 409），需先迁移或删除店铺。

### 3. `shops` 店铺

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `name` | `VARCHAR(100)` | NOT NULL | 店铺名称 |
| `category_id` | `INT` | NOT NULL, FK → `categories.id` (`ON DELETE RESTRICT`) | 分类 ID |
| `location` | `VARCHAR(200)` | NOT NULL, DEFAULT `''` | 位置（食堂/楼层/摊位） |
| `price` | `NUMERIC(8,2)` | NOT NULL, DEFAULT `0`, `CHECK (price >= 0)` | 人均价格（元） |
| `rating` | `NUMERIC(2,1)` | NOT NULL, DEFAULT `0`, `CHECK (rating >= 0 AND rating <= 5)` | 评分 0～5 |
| `business_hours` | `VARCHAR(100)` | NOT NULL, DEFAULT `''` | 营业时间 |
| `tags` | `TEXT[]` | NOT NULL, DEFAULT `'{}'` | 标签（兼容 v0.1 JSON） |
| `description` | `TEXT` | NOT NULL, DEFAULT `''` | 简介 |
| `image_url` | `VARCHAR(500)` | NOT NULL, DEFAULT `''` | 封面图片 URL |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'pending'`, `CHECK (status IN ('pending','published','rejected','offline'))` | 审核 / 上下架状态 |
| `review_note` | `TEXT` | NOT NULL, DEFAULT `''` | 驳回原因（`rejected` 时必填；重新提交或通过后清空） |
| `reviewed_at` | `TIMESTAMPTZ` | NULL | 最近一次审核操作时间（通过 / 驳回 / 下架） |
| `reviewed_by` | `UUID` | NULL, FK → `profiles.id` (`ON DELETE SET NULL`) | 最近一次审核管理员 profile（v0.6.0 由旧 `admins.id` 整数调整） |
| `source` | `VARCHAR(20)` | NOT NULL, DEFAULT `'admin'`, `CHECK (source IN ('admin','user'))` | 提交来源：`admin` 管理员新增 / `user` 用户端上传（v0.5.0） |
| `submitter_device_id` | `VARCHAR(64)` | NULL | 历史匿名设备标识（v0.5.0）；仅管理端脱敏展示，不通过公开接口返回 |
| `submitted_by` | `UUID` | NULL, FK → `profiles.id` (`ON DELETE SET NULL`) | 用户端提交者 profile（v0.6.0）；用户只能查看自己的提交 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间 |

索引：
- `idx_shops_status_category (status, category_id)` — 公开列表只查 `published` 并按分类筛选
- `idx_shops_category (category_id)` — 后台按分类筛选
- `idx_shops_created_at (created_at DESC)` — 默认列表排序
- `idx_shops_source_status_created (source, status, created_at DESC)` — 管理端按来源筛选（v0.5.0）
- `idx_shops_submitter_created (submitter_device_id, created_at DESC)` — 用户端「我的提交记录」（v0.5.0）
- `idx_shops_pending_priority (status, source, created_at DESC)` — 待审核列表「用户提交优先」排序（v0.5.0）
- `idx_shops_submitted_by_created (submitted_by, created_at DESC)` — 用户端「我的提交」按账号查询（v0.6.0）

状态语义与审核流转（v0.3.0）：

| 状态 | 含义 | 公开接口 | 说明 |
|---|---|---|---|
| `pending` | 待审核 | 不返回（详情 404） | 新增店铺默认且固定为 `pending`；已通过 / 已驳回店铺编辑后也会回到 `pending` 并清空审核信息 |
| `published` | 已通过 / 已上架 | 可见 | 仅 `pending` / `rejected` 可审核通过；通过记录 `reviewed_at` 与 `reviewed_by`，清空 `review_note` |
| `rejected` | 已驳回 | 不返回（详情 404） | 驳回时 `review_note` 必填并记录 `reviewed_at` / `reviewed_by`；修改店铺或重新提交后回到 `pending` |
| `offline` | 已下架 | 不返回（详情 404） | 下架后需先「重新提交审核」回到 `pending`，再审核通过；已上架店铺不能直接驳回（需先下架） |

- 历史 `published` 数据在 v0.3 迁移中保持不变。
- 榜单只能添加 `published` 店铺；店铺被驳回 / 下架后不会出现在公开榜单详情中（重新发布或调整后恢复展示）。

### 4. `dishes` 菜品

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `shop_id` | `INT` | NOT NULL, FK → `shops.id` (`ON DELETE CASCADE`) | 所属店铺 |
| `name` | `VARCHAR(100)` | NOT NULL | 菜名 |
| `price` | `NUMERIC(8,2)` | NOT NULL, DEFAULT `0`, `CHECK (price >= 0)` | 价格 |
| `description` | `TEXT` | NOT NULL, DEFAULT `''` | 介绍 |
| `sort` | `INT` | NOT NULL, DEFAULT `0` | 展示顺序（兼容 v0.1 `recommendedDishes` 数组） |

索引：`idx_dishes_shop_id (shop_id)`。

### 5. `rankings` 榜单（v0.3.0 启用）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `title` | `VARCHAR(100)` | NOT NULL | 榜单标题（必填，1–100 字符） |
| `cover_image` | `VARCHAR(500)` | NOT NULL, DEFAULT `''` | 封面图 URL（可选） |
| `description` | `TEXT` | NOT NULL, DEFAULT `''` | 榜单简介（可选） |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'draft'`, `CHECK (status IN ('draft','published','offline'))` | `draft` 草稿 / `published` 已发布 / `offline` 已下线 |
| `sort` | `INT` | NOT NULL, DEFAULT `0` | 排序值，越大越靠前 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间 |

索引：`idx_rankings_status_sort (status, sort DESC, created_at DESC)`。

状态与发布校验：
- `draft`：新建默认状态，公开接口不返回；不添加店铺不可发布。
- `published`：公开接口可见；发布时强制校验：标题非空、至少一个店铺、全部店铺为 `published`，否则 400。
- `offline`：已下线，公开接口不可见；可重新发布（再次执行发布校验）。
- 新建榜单若直接传 `status=published` 会被拒绝（先保存草稿并添加店铺后再发布）。
- 旧版预留字段 `type`、`cover_url`（`cover_image` 的前身）、`published_at` 已由迁移清理/重命名。

### 6. `ranking_items` 榜单条目（v0.3.0 启用）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `ranking_id` | `INT` | NOT NULL, FK → `rankings.id` (`ON DELETE CASCADE`) | 榜单 ID |
| `shop_id` | `INT` | NOT NULL, FK → `shops.id` (`ON DELETE CASCADE`) | 店铺 ID |
| `sort` | `INT` | NOT NULL, DEFAULT `0` | 排序（升序，越小越靠前） |
| `reason` | `TEXT` | NOT NULL, DEFAULT `''` | 推荐理由（可选，≤500 字符） |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间 |

约束与索引：
- `CONSTRAINT uq_ranking_shop UNIQUE (ranking_id, shop_id)`：同一榜单不允许重复添加同一店铺（重复添加接口返回 400）。
- `idx_ranking_items_ranking_sort (ranking_id, sort)`：公开详情按 `sort` 升序展示。
- 删除榜单同步删除其全部条目；删除店铺同步删除该店铺的全部榜单条目（数据库外键 `ON DELETE CASCADE` + 服务层事务清理）。

### 7. `reviews` 店铺评价（v0.4.0 启用）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `shop_id` | `INT` | NOT NULL, FK → `shops.id` (`ON DELETE CASCADE`) | 所属店铺 |
| `device_id` | `VARCHAR(64)` | NOT NULL | 匿名设备标识（`^[A-Za-z0-9_-]{8,64}$`），公开接口不返回，管理端脱敏 |
| `nickname` | `VARCHAR(20)` | NOT NULL, DEFAULT `''`（v0.9 起） | 昵称（≤20 字符；v0.9 修订起不再使用「匿名同学」） |
| `rating` | `INT` | NOT NULL, `CHECK (rating >= 1 AND rating <= 5)` | 星级 1～5 |
| `content` | `TEXT` | NOT NULL | 评价正文（纯文本，≤300 字符，去除首尾空白后非空） |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'published'`, `CHECK (status IN ('published','hidden'))` | `published` 展示中 / `hidden` 已隐藏（管理端操作） |
| `reply` | `TEXT` | NOT NULL, DEFAULT `''` | 店家回复（≤300 字符，空字符串表示无回复） |
| `replied_at` | `TIMESTAMPTZ` | NULL | 回复时间（清空回复时置 NULL） |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 提交时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间（`trg_reviews_updated_at` 触发器维护） |

索引：
- `idx_reviews_shop_status_created (shop_id, status, created_at DESC)` — 公开列表只查 `published` 按时间倒序
- `idx_reviews_status_created (status, created_at DESC)` — 管理端按状态筛选 / 统计
- `idx_reviews_device_shop (device_id, shop_id)` — 设备维度查询

业务规则：
- 同一 `device_id` 对同一店铺每个自然日（Asia/Shanghai）最多提交 1 条评价，重复返回 400；未加数据库唯一约束（评价是对历史有保留的，仅服务层校验）。
- 公开接口仅返回 `status = 'published'` 的评价，且店铺必须为 `published` 且分类 `active`（否则 404）；`reviewCount` / `reviewAvg` 统计同样只计入 `published`。
- 管理员可隐藏（`hidden`）/ 恢复（`published`）/ 回复 / 清空回复 / 删除（硬删除）。
- 店铺删除时评价随外键 `ON DELETE CASCADE` 一并删除。

### 8. `shop_votes` 店铺人气投票（v0.4.0 启用为 `votes`，v0.7.0 重命名保留历史数据）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `shop_id` | `INT` | NOT NULL, FK → `shops.id` (`ON DELETE CASCADE`) | 所属店铺 |
| `device_id` | `VARCHAR(64)` | NOT NULL | 匿名设备标识，公开接口不返回 |
| `vote_date` | `DATE` | NOT NULL | 投票自然日（Asia/Shanghai） |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 投票时间 |

约束与索引：
- `CONSTRAINT uq_vote_shop_device_date UNIQUE (shop_id, device_id, vote_date)`：同一设备对同一店铺每天仅 1 票；并发重复由该约束（`23505`）兜底并转为 400。
- `idx_votes_shop_date (shop_id, vote_date)` — 店铺累计 / 今日票数统计。
- `idx_votes_date (vote_date)` — 今日票数全局统计。

业务规则：
- 投票 / 取消投票仅操作当天的记录（`vote_date = 今日`）；取消后当天可重新投票。
- 「今日票数」按 Asia/Shanghai 自然日（UTC+8）统计；`vote_date` 由服务端写入，不信任客户端。
- 店铺删除时投票随外键 `ON DELETE CASCADE` 一并删除。

### 9. `profiles` 用户资料（v0.6.0）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `UUID` | PK, FK → `auth.users.id` (`ON DELETE CASCADE`，仅 Supabase 存在 auth.users 时添加) | 与 Supabase Auth 用户一一对应 |
| `nickname` | `VARCHAR(50)` | NOT NULL, DEFAULT `''` | 昵称；注册时取 `raw_user_meta_data.nickname`，缺省取邮箱前缀 |
| `avatar_url` | `VARCHAR(500)` | NOT NULL, DEFAULT `''` | 头像地址 |
| `role` | `VARCHAR(20)` | NOT NULL, DEFAULT `'user'`, `CHECK (role IN ('user','admin','super_admin'))` | 角色；**不开放注册管理员**，仅由数据库配置（`UPDATE profiles SET role = 'admin' WHERE id = '<uuid>'`） |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间（触发器 `trg_profiles_updated_at`） |

- 触发器 `on_auth_user_created`：Supabase `auth.users` 新增用户后自动插入 `profiles`（角色固定 `user`，忽略客户端元数据中的 `role`）。
- 触发器/函数仅在检测到 Supabase `auth.users` 时创建；本地普通 PostgreSQL 可执行同一迁移，仅跳过 auth 相关部分。

### 10. `shop_reviews` 店铺审核记录（v0.6.0）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `shop_id` | `INT` | NOT NULL, FK → `shops.id` (`ON DELETE CASCADE`) | 被审核店铺 |
| `status` | `VARCHAR(20)` | NOT NULL, `CHECK (status IN ('approved','rejected'))` | 审核结果：通过 / 驳回 |
| `reason` | `TEXT` | NOT NULL, DEFAULT `''` | 驳回原因（通过为空字符串） |
| `reviewer_id` | `UUID` | NULL, FK → `profiles.id` (`ON DELETE SET NULL`) | 审核管理员 profile |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 审核时间 |

索引：`idx_shop_reviews_shop_created (shop_id, created_at DESC)`、`idx_shop_reviews_reviewer (reviewer_id)`。管理端 approve / reject 在同一事务写入 `shop_reviews`；用户可在「我的提交」查看本人店铺的审核记录。

### 11. `favorites` 云端收藏（v0.6.0）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `user_id` | `UUID` | NOT NULL, FK → `profiles.id` (`ON DELETE CASCADE`) | 收藏用户 |
| `shop_id` | `INT` | NOT NULL, FK → `shops.id` (`ON DELETE CASCADE`) | 收藏店铺 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 收藏时间 |

约束与索引：`PRIMARY KEY (user_id, shop_id)`（user_id + shop_id 唯一）、`idx_favorites_shop (shop_id)`、`idx_favorites_user_created (user_id, created_at DESC)`。普通用户只能管理自己的收藏，下架店铺不通过收藏接口返回详情但收藏关系保留。

### 12. `posts` 社区帖子（v0.7.0）

| 字段 | 类型 | 约束 / 说明 |
|---|---|---|
| `id` | `SERIAL` | PK |
| `user_id` | `UUID` | NOT NULL；`REFERENCES profiles(id) ON DELETE CASCADE`；Supabase 下额外添加 `fk_posts_auth_user` → `auth.users(id) ON DELETE CASCADE` |
| `author_id` | `UUID` | NOT NULL；`fk_posts_author_profile` → `profiles(id) ON DELETE CASCADE`，Supabase 下额外 `fk_posts_author_auth_user` → `auth.users(id) ON DELETE CASCADE`；`chk_posts_author_same_user CHECK (author_id = user_id)`；由后端取当前登录用户写入 |
| `author_name` | `VARCHAR(50)` | NOT NULL DEFAULT `''`；后端按 `profiles.nickname` 写入的冗余昵称（最多 50 字符）；前端传入的 `author_name` 被忽略；显示优先取 `profiles.nickname` 当前值 |
| `title` | `VARCHAR(120)` | NOT NULL，去除首尾空白后非空 |
| `content` | `TEXT` | NOT NULL，去除首尾空白后非空 |
| `shop_id` | `INT` | NULL；`REFERENCES shops(id) ON DELETE SET NULL`；仅可关联 `published` 且分类 `active` 的店铺 |
| `status` | `VARCHAR(20)` | 默认 `published`，`CHECK (status IN ('published','hidden'))`；公开接口只返回 `published` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | 默认 `NOW()`，`updated_at` 由触发器 `trg_posts_updated_at` 更新 |

### 13. `post_comments` 社区评论（v0.7.0）

| 字段 | 类型 | 约束 / 说明 |
|---|---|---|
| `id` | `SERIAL` | PK |
| `post_id` | `INT` | NOT NULL；`REFERENCES posts(id) ON DELETE CASCADE` |
| `user_id` | `UUID` | NOT NULL；`REFERENCES profiles(id) ON DELETE CASCADE` |
| `author_id` | `UUID` | NOT NULL；`fk_post_comments_author_profile` → `profiles(id) ON DELETE CASCADE`，Supabase 下额外 `fk_post_comments_author_auth_user` → `auth.users(id) ON DELETE CASCADE`；`chk_post_comments_author_same_user CHECK (author_id = user_id)` |
| `author_name` | `VARCHAR(50)` | NOT NULL DEFAULT `''`；后端按 `profiles.nickname` 写入的冗余昵称；前端传入忽略 |
| `content` | `TEXT` | NOT NULL，非空（1–1000 字由接口校验） |
| `parent_id` | `INT` | NULL；`REFERENCES post_comments(id) ON DELETE CASCADE`；保留字段，第一版不支持多层评论交互 |
| `status` | `VARCHAR(20)` | 默认 `published`，`CHECK (status IN ('published','hidden'))` |
| `created_at` | `TIMESTAMPTZ` | 默认 `NOW()` |

### 14. `post_likes` 帖子点赞（v0.7.0）

| 字段 | 类型 | 约束 / 说明 |
|---|---|---|
| `id` | `SERIAL` | PK |
| `post_id` | `INT` | NOT NULL；`REFERENCES posts(id) ON DELETE CASCADE` |
| `user_id` | `UUID` | NOT NULL；`REFERENCES profiles(id) ON DELETE CASCADE` |
| `created_at` | `TIMESTAMPTZ` | 默认 `NOW()` |
| 唯一约束 | — | `uq_post_like_user_post UNIQUE (user_id, post_id)` |

### 15. `votes` 帖子投票（v0.7.0）

| 字段 | 类型 | 约束 / 说明 |
|---|---|---|
| `id` | `SERIAL` | PK |
| `post_id` | `INT` | NULL；`REFERENCES posts(id) ON DELETE CASCADE`；关联帖子时只能关联自己的已发布帖子 |
| `user_id` | `UUID` | NOT NULL；创建人，`REFERENCES profiles(id) ON DELETE CASCADE` |
| `title` | `VARCHAR(200)` | NOT NULL，非空 |
| `status` | `VARCHAR(20)` | 默认 `published`，`CHECK (status IN ('published','hidden'))`；帖子下架时同步置为 `hidden` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | 默认 `NOW()`，触发器 `trg_votes_updated_at` 更新 |

### 16. `vote_options` 投票选项（v0.7.0）

| 字段 | 类型 | 约束 / 说明 |
|---|---|---|
| `id` | `SERIAL` | PK |
| `vote_id` | `INT` | NOT NULL；`REFERENCES votes(id) ON DELETE CASCADE` |
| `text` | `VARCHAR(200)` | NOT NULL，非空；每投票 2–10 个选项 |
| `sort` | `INT` | 默认 `0`，按创建顺序递增 |
| `created_at` | `TIMESTAMPTZ` | 默认 `NOW()` |

### 17. `vote_records` 投票记录（v0.7.0）

| 字段 | 类型 | 约束 / 说明 |
|---|---|---|
| `id` | `SERIAL` | PK |
| `vote_id` | `INT` | NOT NULL；`REFERENCES votes(id) ON DELETE CASCADE` |
| `option_id` | `INT` | NOT NULL；`REFERENCES vote_options(id) ON DELETE CASCADE`；服务层校验选项属于该投票 |
| `user_id` | `UUID` | NOT NULL；`REFERENCES profiles(id) ON DELETE CASCADE` |
| `created_at` | `TIMESTAMPTZ` | 默认 `NOW()` |
| 唯一约束 | — | `uq_vote_record_user_vote UNIQUE (user_id, vote_id)`（同一用户同一投票只能投一次） |

### 18. `reports` 举报（v0.7.0）

| 字段 | 类型 | 约束 / 说明 |
|---|---|---|
| `id` | `SERIAL` | PK |
| `reporter_id` | `UUID` | NOT NULL；`REFERENCES profiles(id) ON DELETE CASCADE` |
| `target_type` | `VARCHAR(20)` | NOT NULL；`CHECK (target_type IN ('post','comment'))` |
| `target_id` | `INT` | NOT NULL；指向帖子或评论 ID（多态，服务层校验存在且正常展示） |
| `reason` | `VARCHAR(500)` | NOT NULL，非空（1–500 字） |
| `status` | `VARCHAR(20)` | 默认 `pending`，`CHECK (status IN ('pending','resolved','rejected'))` |
| `created_at` / `handled_at` / `handled_by` | `TIMESTAMPTZ` / `TIMESTAMPTZ` / `UUID` | 举报时间、处理时间、处理管理员（`handled_by` → `profiles.id ON DELETE SET NULL`） |

## 三、建表 SQL

以下为 v0.4.0 全量建表 SQL（等价文件：`server/sql/schema.sql`，可重复执行；末尾含 Supabase RLS 加固块）。

```sql
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS admins (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(50)  NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'admin'
                CHECK (role IN ('admin', 'super_admin')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(50)  NOT NULL UNIQUE,
  icon       VARCHAR(255) NOT NULL DEFAULT '',
  sort       INT          NOT NULL DEFAULT 0,
  status     VARCHAR(20)  NOT NULL DEFAULT 'active'
             CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shops (
  id             SERIAL PRIMARY KEY,
  name           VARCHAR(100)   NOT NULL,
  category_id    INT            NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  location       VARCHAR(200)   NOT NULL DEFAULT '',
  price          NUMERIC(8, 2)  NOT NULL DEFAULT 0 CHECK (price >= 0),
  rating         NUMERIC(2, 1)  NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  business_hours VARCHAR(100)   NOT NULL DEFAULT '',
  tags           TEXT[]         NOT NULL DEFAULT '{}',
  description    TEXT           NOT NULL DEFAULT '',
  image_url      VARCHAR(500)   NOT NULL DEFAULT '',
  status         VARCHAR(20)    NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'published', 'rejected', 'offline')),
  review_note    TEXT           NOT NULL DEFAULT '',
  reviewed_at    TIMESTAMPTZ    NULL,
  reviewed_by    INT            NULL REFERENCES admins(id) ON DELETE SET NULL,
  source         VARCHAR(20)    NOT NULL DEFAULT 'admin'
                 CHECK (source IN ('admin', 'user')),
  submitter_device_id VARCHAR(64) NULL,
  created_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shops_status_category ON shops (status, category_id);
CREATE INDEX IF NOT EXISTS idx_shops_category ON shops (category_id);
CREATE INDEX IF NOT EXISTS idx_shops_created_at ON shops (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shops_source_status_created ON shops (source, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shops_submitter_created ON shops (submitter_device_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shops_pending_priority ON shops (status, source, created_at DESC);

CREATE TABLE IF NOT EXISTS dishes (
  id          SERIAL PRIMARY KEY,
  shop_id     INT           NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name        VARCHAR(100)  NOT NULL,
  price       NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  description TEXT          NOT NULL DEFAULT '',
  sort        INT           NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_dishes_shop_id ON dishes (shop_id);

CREATE TABLE IF NOT EXISTS rankings (
  id          SERIAL PRIMARY KEY,
  title       VARCHAR(100) NOT NULL,
  cover_image VARCHAR(500) NOT NULL DEFAULT '',
  description TEXT         NOT NULL DEFAULT '',
  status      VARCHAR(20)  NOT NULL DEFAULT 'draft'
              CHECK (status IN ('draft', 'published', 'offline')),
  sort        INT          NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rankings_status_sort ON rankings (status, sort DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS ranking_items (
  id         SERIAL PRIMARY KEY,
  ranking_id INT  NOT NULL REFERENCES rankings(id) ON DELETE CASCADE,
  shop_id    INT  NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  sort       INT  NOT NULL DEFAULT 0,
  reason     TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ranking_shop UNIQUE (ranking_id, shop_id)
);
CREATE INDEX IF NOT EXISTS idx_ranking_items_ranking_sort ON ranking_items (ranking_id, sort);

CREATE TABLE IF NOT EXISTS reviews (
  id         SERIAL PRIMARY KEY,
  shop_id    INT          NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  device_id  VARCHAR(64)  NOT NULL,
  nickname   VARCHAR(20)  NOT NULL DEFAULT '',
  rating     INT          NOT NULL CHECK (rating >= 1 AND rating <= 5),
  content    TEXT         NOT NULL,
  status     VARCHAR(20)  NOT NULL DEFAULT 'published'
             CHECK (status IN ('published', 'hidden')),
  reply      TEXT         NOT NULL DEFAULT '',
  replied_at TIMESTAMPTZ  NULL,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reviews_shop_status_created ON reviews (shop_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_status_created ON reviews (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_device_shop ON reviews (device_id, shop_id);

CREATE TABLE IF NOT EXISTS votes (
  id         SERIAL PRIMARY KEY,
  shop_id    INT         NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  device_id  VARCHAR(64) NOT NULL,
  vote_date  DATE        NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_vote_shop_device_date UNIQUE (shop_id, device_id, vote_date)
);
CREATE INDEX IF NOT EXISTS idx_votes_shop_date ON votes (shop_id, vote_date);
CREATE INDEX IF NOT EXISTS idx_votes_date ON votes (vote_date);

DROP TRIGGER IF EXISTS trg_admins_updated_at ON admins;
CREATE TRIGGER trg_admins_updated_at BEFORE UPDATE ON admins
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_categories_updated_at ON categories;
CREATE TRIGGER trg_categories_updated_at BEFORE UPDATE ON categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_shops_updated_at ON shops;
CREATE TRIGGER trg_shops_updated_at BEFORE UPDATE ON shops
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_rankings_updated_at ON rankings;
CREATE TRIGGER trg_rankings_updated_at BEFORE UPDATE ON rankings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_ranking_items_updated_at ON ranking_items;
CREATE TRIGGER trg_ranking_items_updated_at BEFORE UPDATE ON ranking_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_reviews_updated_at ON reviews;
CREATE TRIGGER trg_reviews_updated_at BEFORE UPDATE ON reviews
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
```

Supabase RLS 加固块（`schema.sql` 末尾以 `DO $$` 块对 8 张业务表 `ENABLE ROW LEVEL SECURITY` 并 `REVOKE ALL FROM anon, authenticated`；仅在 `anon` / `authenticated` 角色存在时执行，本地普通 PostgreSQL 自动跳过）。

### 从 v0.2 升级到 v0.3 的正式迁移 SQL

> 文件：`server/sql/migrations/20261228_v0_3_0_shop_review_and_rankings.sql`（可重复执行，单事务）

迁移内容：

1. `shops` 新增 `review_note TEXT NOT NULL DEFAULT ''`、`reviewed_at TIMESTAMPTZ NULL`、`reviewed_by INT NULL`（条件添加外键 `fk_shops_reviewed_by → admins(id) ON DELETE SET NULL`）。
2. `shops.status` 默认值改为 `'pending'`；重建 CHECK 约束为 `('pending','published','rejected','offline')`（保留历史 `published` 数据不变）。
3. `rankings` 兼容旧 v0.2 预留表：`cover_url → cover_image` 重命名（若旧列存在且新列不存在）、补齐 `cover_image` 与 `sort`、删除旧列 `type` / `published_at`、重建 `rankings_status_check`、重建索引 `idx_rankings_status_sort (status, sort DESC, created_at DESC)`。
4. `ranking_items` 补齐 `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`、确保 `uq_ranking_shop (ranking_id, shop_id)` 唯一约束与 `idx_ranking_items_ranking_sort` 索引。
5. 重建 `trg_shops_updated_at`、`trg_rankings_updated_at`、`trg_ranking_items_updated_at` 触发器。
6. 不修改历史 `published` 店铺数据；不写入任何管理员账号或密码。

执行方式（任选其一）：

- Supabase：Dashboard → SQL Editor → 新建查询 → 粘贴迁移文件全文执行（本地已连续执行两次验证幂等）。
- 本地 / 任意 PostgreSQL：`psql "$DATABASE_URL" -f server/sql/migrations/20261228_v0_3_0_shop_review_and_rankings.sql`。
- 全新环境可直接执行 `server/sql/schema.sql`（已是 v0.3 最新结构），再按需执行 `server/sql/seed-demo.sql`。

> 兜底方式：在本地配置 `DATABASE_URL` 后执行 `cd server && npm run migration:run`（初始迁移已同步 v0.4 结构）。`synchronize` 始终为 `false`，生产不依赖 ORM 自动建表。

### 从 v0.3 升级到 v0.4 的正式迁移 SQL

> 文件：`server/sql/migrations/20261228_v0_4_0_reviews_and_votes.sql`（可重复执行，单事务 `BEGIN … COMMIT`）

迁移内容：

1. 新增 `reviews` 表（评价：`shop_id`、`device_id`、`nickname`、`rating` 1–5、`content`、`status` `published/hidden`、`reply`、`replied_at`、`created_at`、`updated_at`）及 3 个索引（`idx_reviews_shop_status_created`、`idx_reviews_status_created`、`idx_reviews_device_shop`）。
2. 新增 `votes` 表（投票：`shop_id`、`device_id`、`vote_date DATE`、`created_at`）与唯一约束 `uq_vote_shop_device_date (shop_id, device_id, vote_date)`，2 个索引（`idx_votes_shop_date`、`idx_votes_date`）。
3. 两表外键均指向 `shops(id) ON DELETE CASCADE`，删除店铺时评价与投票自动级联删除。
4. `CREATE OR REPLACE FUNCTION set_updated_at()` 并重建 `trg_reviews_updated_at` 触发器（`votes` 无 `updated_at`，不需要触发器）。
5. Supabase 安全加固：`anon` / `authenticated` 角色存在时对 `reviews`、`votes` 开启 RLS 并收回全部权限。
6. 不修改既有表数据（店铺、分类、菜品、榜单、管理员均保持不变）。

执行方式（任选其一）：

- Supabase：Dashboard → SQL Editor → 新建查询 → 粘贴迁移文件全文执行（本地已连续执行两次验证幂等）。
- 本地 / 任意 PostgreSQL：`psql "$DATABASE_URL" -f server/sql/migrations/20261228_v0_4_0_reviews_and_votes.sql`。
- 全新环境可直接执行 `server/sql/schema.sql`（已是 v0.4 最新结构），再按需执行 `server/sql/seed-demo.sql`。

### 从 v0.4 升级到 v0.5 的正式迁移 SQL

> 文件：`server/sql/migrations/20261228_v0_5_0_user_submit_shops.sql`（可重复执行，单事务 `BEGIN … COMMIT`）

迁移内容：

1. `shops` 表新增 `source VARCHAR(20) NOT NULL DEFAULT 'admin'`，并加 `CHECK (source IN ('admin','user'))` 约束（既有店铺自动归为 `admin`）。
2. `shops` 表新增 `submitter_device_id VARCHAR(64) NULL`，记录用户端提交时的匿名设备标识（仅管理端脱敏展示）。
3. 新增 3 个索引：`idx_shops_source_status_created`（管理端来源筛选）、`idx_shops_submitter_created`（我的提交记录）、`idx_shops_pending_priority`（待审核用户提交优先排序）。
4. 不修改任何既有数据（店铺、分类、菜品、榜单、评价、投票、管理员均保持不变）。

执行方式（任选其一）：

- Supabase：Dashboard → SQL Editor → 新建查询 → 粘贴迁移文件全文执行（线上已连续执行两次验证幂等）。
- 本地 / 任意 PostgreSQL：`psql "$DATABASE_URL" -f server/sql/migrations/20261228_v0_5_0_user_submit_shops.sql`。
- 全新环境可直接执行 `server/sql/schema.sql`（已是 v0.5 最新结构），再按需执行 `server/sql/seed-demo.sql`。

### 从 v0.6 升级到 v0.7 的正式迁移 SQL

迁移文件（按顺序执行，执行前必须备份数据库）：

1. [`server/sql/migrations/20261228_v0_7_0_community_posts_votes.sql`](../server/sql/migrations/20261228_v0_7_0_community_posts_votes.sql)
2. [`server/sql/migrations/20261228_v0_7_0_author_nickname.sql`](../server/sql/migrations/20261228_v0_7_0_author_nickname.sql)

迁移内容：

- 将旧店铺人气投票表 `votes` 重命名为 `shop_votes`（保留全部历史数据），再创建新的帖子投票表 `votes` / `vote_options` / `vote_records`；
- 新建 `posts` / `post_comments` / `post_likes` / `reports`，添加索引、唯一约束、`updated_at` 触发器及 Supabase `posts.user_id → auth.users` 外键；
- 重建 RLS 策略与授权，涵盖全部旧表与 7 张新表；
- 第二支迁移为 `posts / post_comments` 增加 `author_id`（与 `user_id` 一致，外键关联 `profiles` 与 Supabase `auth.users`）与 `author_name`（按既有 `profiles.nickname` 回填，无昵称保持空字符串），添加 `CHECK (author_id = user_id)`、索引，并更新帖子 / 评论 RLS：登录用户只能写入 `author_id = auth.uid()` 且 `author_name` 与本人 `profiles.nickname` 一致的记录，防止伪造作者昵称；
- 两支迁移均单事务、可重复执行；不删除店铺、榜单、评价、收藏、账号与旧人气投票数据；
- 生产升级顺序：**先备份** → 在 Supabase SQL Editor 依次执行上述两支迁移 → 再部署 v0.7.0 后端（由于 `votes` 表名变更，必须先迁移数据库再切后端）；
- 本地验证：以旧版 v0.7 结构（无 `author_id / author_name`）+ 既有帖子 / 评论数据模拟，先 `pg_dump` 备份，再连续执行新迁移两次均成功；旧数据 `author_id` 回填为 `user_id`、`author_name` 回填为 `profiles.nickname`，店铺 / 榜单数据条数保持不变。

### 从 v0.5 升级到 v0.6 的正式迁移 SQL

> 文件：`server/sql/migrations/20261228_v0_6_0_supabase_auth_accounts.sql`（可重复执行，单事务 `BEGIN … COMMIT`）

迁移内容：

1. 新增 `profiles` 表（`id / nickname / avatar_url / role / created_at / updated_at`），存在 `auth.users` 时添加外键与注册触发器 `on_auth_user_created`（角色固定 `user`）。
2. `shops` 新增 `submitted_by UUID → profiles(id)`；`review_note / reviewed_at` 幂等补齐；`reviewed_by` 由旧 `admins(id)` 整数转换为 `profiles(id)` UUID 外键（旧管理员 ID 无法映射，历史审核人置空）；新增索引 `idx_shops_submitted_by_created`。
3. 新增 `shop_reviews` 表（审核记录，approve / reject 事务写入）。
4. 新增 `favorites` 表（`PRIMARY KEY (user_id, shop_id)`，user_id + shop_id 唯一）。
5. 配置 Supabase RLS 策略（`profiles / categories / shops / dishes / rankings / ranking_items / reviews / votes / shop_reviews / favorites`）：游客仅可读 `published` 店铺 / 榜单 / 评价与 `active` 分类；登录用户可提交 `pending` 店铺（`submitted_by = auth.uid()`）、查看自己的提交与审核记录、管理自己的收藏、仅可更新自己的 `nickname / avatar_url`；管理员通过 `public.is_admin()`（`profiles.role IN ('admin','super_admin')`）可审核店铺、写入审核记录、管理榜单与分类；普通用户无法改 `role`（列权限 + RLS）、无法越权写店铺状态或他人收藏。无可信 `anon / authenticated` 角色或 `auth` schema 的本地 PostgreSQL 自动跳过 RLS 部分。

执行方式：

- Supabase：Dashboard → SQL Editor → 新建查询 → 粘贴迁移文件全文执行；或 `psql "$DATABASE_URL" -f server/sql/migrations/20261228_v0_6_0_supabase_auth_accounts.sql`。
- 本地 PostgreSQL：`psql -U postgres -d campus_food -f server/sql/migrations/20261228_v0_6_0_supabase_auth_accounts.sql`（可连续执行两次验证幂等；本地 RLS 可用 `server/scripts/rls-test.py` 在临时库创建模拟 auth schema 后验证）。
- 全新环境可直接执行 `server/sql/schema.sql`（已是 v0.6 最新结构，含 RLS 策略块）。

## 三（续）、v0.8.0 新增表结构、约束与迁移 SQL

> 迁移文件：[`server/sql/migrations/20261229_v0_8_0_social_merchant.sql`](../server/sql/migrations/20261229_v0_8_0_social_merchant.sql)（单事务 `BEGIN … COMMIT`，可重复执行；仅新增表 / 列 / 索引 / 约束 / RLS，不删除、不覆盖现有店铺、榜单、账号、帖子与评论数据）
> **执行前必须先备份数据库**：`server/scripts/backup-db.sh`（输出 `server/backups/campus-food-before-migration-<时间>.dump`，已加入 `.gitignore`）或 `pg_dump -Fc "$DATABASE_URL" -f backup-before-v0.8.0.dump`。
> 全新环境可直接执行已同步的 `server/sql/schema.sql`（含 v0.8.0 全部表 / 约束 / RLS）。

### 1. `conversations` 私信会话

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 会话 ID |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间（`trg_conversations_updated_at`） |

### 2. `conversation_participants` 会话参与者

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `conversation_id` | `INT` | NOT NULL, FK → `conversations(id)` CASCADE, PK | 会话 ID |
| `user_id` | `UUID` | NOT NULL, FK → `profiles(id)` CASCADE（Supabase 同时 FK → `auth.users(id)`）, PK | 参与者用户 |
| `joined_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 加入时间 |
| `last_read_at` | `TIMESTAMPTZ` | NULL | 最后已读时间 |

约束与触发器：主键 `(conversation_id, user_id)` 即唯一约束；触发器 `trg_conversation_participants_limit`（`enforce_conversation_participants_limit`）保证**一个会话最多 2 名参与者**；索引 `idx_conversation_participants_user (user_id)`。

### 3. `messages` 私信消息

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 消息 ID |
| `conversation_id` | `INT` | NOT NULL, FK → `conversations(id)` CASCADE | 所属会话 |
| `sender_id` | `UUID` | NOT NULL, FK → `profiles(id)` CASCADE（Supabase 同时 FK → `auth.users(id)`，`fk_messages_sender_auth_user`） | 发送者（后端按登录用户写入） |
| `content` | `TEXT` | NOT NULL, `CHECK` 去空白非空且 ≤ 2000 字符 | 文本内容（第一版仅文本） |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 发送时间 |
| `is_read` | `BOOLEAN` | NOT NULL, DEFAULT `FALSE` | 是否已读 |

索引：`idx_messages_conversation_created (conversation_id, created_at ASC, id ASC)`、`idx_messages_sender (sender_id)`、`idx_messages_unread (conversation_id, is_read) WHERE is_read = FALSE`。

### 4. `user_follows` 关注关系

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `follower_id` | `UUID` | NOT NULL, FK → `profiles(id)` / `auth.users(id)` CASCADE | 关注者（后端按登录用户生成） |
| `following_id` | `UUID` | NOT NULL, FK → `profiles(id)` / `auth.users(id)` CASCADE | 被关注者 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 关注时间 |

约束与索引：`uq_user_follows_follower_following UNIQUE (follower_id, following_id)`；`chk_user_follows_not_self CHECK (follower_id <> following_id)`（禁止关注自己）；`idx_user_follows_following (following_id, created_at DESC)`、`idx_user_follows_follower (follower_id, created_at DESC)`。

### 5. `shop_claims` 商家认领

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `shop_id` | `INT` | NOT NULL, FK → `shops(id)` CASCADE | 被认领店铺 |
| `applicant_id` | `UUID` | NOT NULL, FK → `profiles(id)` / `auth.users(id)` CASCADE | 申请人（后端按登录用户生成，忽略前端传入） |
| `contact` | `VARCHAR(100)` | NOT NULL, `CHECK` 去空白非空 | 联系方式 |
| `reason` | `TEXT` | NOT NULL, `CHECK` 去空白非空 | 申请说明 |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'pending'`, `CHECK IN ('pending','approved','rejected','revoked')` | 审核状态 |
| `review_note` | `TEXT` | NOT NULL, DEFAULT `''` | 审核原因（驳回必填） |
| `reviewed_by` | `UUID` | NULL, FK → `profiles(id)` / `auth.users(id)` SET NULL | 审核管理员 |
| `reviewed_at` | `TIMESTAMPTZ` | NULL | 审核时间 |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 时间戳（`trg_shop_claims_updated_at`） |

约束与函数：
- `uq_shop_claims_one_approved UNIQUE (shop_id) WHERE status = 'approved'`：**每个店铺只能有一个 approved 认领记录**；
- `uq_shop_claims_active_applicant UNIQUE (shop_id, applicant_id) WHERE status IN ('pending','approved')`：同一用户对同一店铺不可重复有效申请；
- 索引：`idx_shop_claims_status_created`、`idx_shop_claims_shop`、`idx_shop_claims_applicant`；
- `public.has_approved_shop_claim(INT)`（`SECURITY DEFINER`）：供 RLS 与公开店铺「已认证商家」判断使用，避免受 `shop_claims` 自身 RLS 影响。

### 6. `notifications` 站内通知

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 主键 |
| `user_id` | `UUID` | NOT NULL, FK → `profiles(id)` / `auth.users(id)` CASCADE | 接收人 |
| `type` | `VARCHAR(40)` | NOT NULL | 通知类型（如 `follow_post`、`shop_claim_approved` / `rejected` / `revoked`） |
| `title` | `VARCHAR(120)` | NOT NULL | 标题 |
| `content` | `TEXT` | NOT NULL, DEFAULT `''` | 正文 |
| `related_type` | `VARCHAR(30)` | NULL | 关联类型（如 `post` / `shop_claim`） |
| `related_id` | `INT` | NULL | 关联 ID |
| `is_read` | `BOOLEAN` | NOT NULL, DEFAULT `FALSE` | 是否已读 |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 创建时间 |

索引：`idx_notifications_user_created (user_id, created_at DESC)`、`idx_notifications_unread (user_id, is_read) WHERE is_read = FALSE`。

### 7. `posts` 与 `reports` 增强（v0.8.0）

- `posts` 新增：`images TEXT[] NOT NULL DEFAULT '{}'`、`category VARCHAR(20) NOT NULL DEFAULT 'food'`（`chk_posts_category CHECK (category IN ('food','shop','help'))`）、`is_pinned BOOLEAN NOT NULL DEFAULT FALSE`、`is_featured BOOLEAN NOT NULL DEFAULT FALSE`；索引 `idx_posts_category_created`、`idx_posts_pinned_created`、`idx_posts_featured`。
- `reports.target_type` CHECK 扩展为 `('post','comment','message')`；新增部分索引 `idx_reports_target_message (target_type, target_id) WHERE target_type = 'message'`。

### 8. v0.8.0 RLS 配置

> 仅在 Supabase `anon / authenticated` 角色与 `auth.users / auth.uid()` 存在时执行（本地普通 PostgreSQL 自动跳过），与 `server/sql/schema.sql` 末尾 RLS 块保持一致。

| 表 | 授权（`authenticated`） | 策略要点 |
|---|---|---|
| `conversations` | SELECT | 仅参与者可读自己参与的会话；管理员可读（`is_admin()`） |
| `conversation_participants` | SELECT、`UPDATE(last_read_at)` | 仅可读 / 更新自己所在会话的参与者记录；不可改 `user_id / conversation_id` |
| `messages` | SELECT、INSERT、`UPDATE(is_read)` | 仅参与者可读会话内消息；INSERT 强制 `sender_id = auth.uid()` 且所属会话为本人参与；**不可更新消息正文 / 会话 / 发送者**（列级授权兜底） |
| `user_follows` | `anon / authenticated` SELECT；`authenticated` INSERT、DELETE | 公开可读（`SELECT USING (true)` 供公开关注 / 粉丝列表）；INSERT 强制 `follower_id = auth.uid()` 且 `follower_id <> following_id`；仅本人可取消关注（`DELETE USING (follower_id = auth.uid())`）；管理员 `is_admin()` 可管理 |
| `shop_claims` | SELECT、INSERT、UPDATE（无普通用户 UPDATE 策略） | 普通用户仅可读自己的申请或管理员读全部；INSERT 强制 `applicant_id = auth.uid()`、`status = 'pending'`、`review_note = ''`、`reviewed_by / reviewed_at IS NULL`、店铺 `published` 且分类 `active` 且无 approved 认领（`has_approved_shop_claim(shop_id) = FALSE`）；非管理员 UPDATE 无匹配策略不会生效；管理员通过 `is_admin()` 审核 / 解除 |
| `notifications` | SELECT、`UPDATE(is_read)`、INSERT（无普通用户 INSERT 策略） | 仅可读 / 标记自己的通知（`user_id = auth.uid()`）；管理员可读全部；非管理员无 INSERT 策略（通知由后端写入，`GRANT INSERT` 仅作序列 / 管理员策略配套） |

- `anon` 对以上 6 张表无任何权限（`REVOKE ALL`）。
- 验证脚本：`server/scripts/rls-v0_8_0-test.py`（自建临时库 + 模拟 `auth` schema，47 项断言全部通过）；v0.7 RLS 回归：`server/scripts/rls-test.py`（79 项）。

### 9. 本地迁移与数据保护验证

- 备份：`server/scripts/backup-db.sh` 支持 `DATABASE_URL` 或 `PGHOST / PGPORT / PGUSER / PGDATABASE / PGPASSWORD`，输出 `server/backups/campus-food-before-migration-<时间>.dump`。
- 本地验证库 `campus_food_v080_test` 由 v0.7 schema + seed + 旧数据（店铺 / 榜单 / 帖子 / 评论）升级：先备份 → 执行迁移 SQL 两次均成功 → 旧数据行数保持不变、字段正常；全新库 `campus_food_v080_fresh` 直接执行最新 `schema.sql` 成功。
- 生产升级顺序：**先备份** → Supabase SQL Editor 执行 `20261229_v0_8_0_social_merchant.sql` → 再部署 v0.8.0 后端、管理后台与用户端。

## 三（续二）、v0.9.0 新增表结构、约束与迁移 SQL

> 迁移文件：[`server/sql/migrations/20261229_v0_9_0_ratings_rankings.sql`](../server/sql/migrations/20261229_v0_9_0_ratings_rankings.sql)（单事务 `BEGIN … COMMIT`，可重复执行；仅新增表 / 列 / 索引 / 约束 / RLS，不删除、不覆盖现有店铺、榜单、账号、帖子、评论与评价数据）
> **执行前必须先备份数据库**：`server/scripts/backup-db.sh`（输出 `server/backups/campus-food-before-migration-<时间>.dump`，已加入 `.gitignore`）或 `pg_dump -Fc "$DATABASE_URL" -f backup-before-v0.9.0.dump`。
> 全新环境可直接执行已同步的 `server/sql/schema.sql`（含 v0.9.0 全部表 / 约束 / RLS）。
> 说明：需求列出的 `shop_reviews` 与 v0.6 已有的店铺审核记录表同名；为不覆盖既有审核记录与数据，v0.9.0 **不修改、不重建** `shop_reviews`，用户文字评价统一存放在 `shop_ratings.review`。

### 1. `shop_ratings` 用户评分与评价

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 评分 ID |
| `shop_id` | `INT` | NOT NULL, FK → `shops(id)` CASCADE | 店铺 |
| `user_id` | `UUID` | NOT NULL, FK → `profiles(id)` CASCADE（Supabase 同时 FK → `auth.users(id)`，`fk_shop_ratings_user_auth_user`） | 评分用户（后端按登录用户生成） |
| `score` | `NUMERIC(2,1)` | NOT NULL, `CHECK (score >= 1 AND score <= 5)`、`CHECK (score * 2 = floor(score * 2))` | 1–5 分；数据库结构保持不变，v0.9.0 后端接口仅接受 1–5 整数（历史半星数据按整数桶统计展示） |
| `review` | `TEXT` | NOT NULL, DEFAULT `''`, `CHECK (char_length(review) <= 1000)` | 文字评价（可空字符串） |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'active'`, `CHECK IN ('active','hidden','deleted')` | 正常 / 管理员隐藏 / 管理员软删除（可恢复） |
| `hidden_reason` | `TEXT` | NOT NULL, DEFAULT `''` | 隐藏 / 删除原因（管理员必填） |
| `handled_by` | `UUID` | NULL, FK → `profiles(id)` SET NULL（Supabase 同时 FK → `auth.users(id)`） | 处理管理员 |
| `handled_at` | `TIMESTAMPTZ` | NULL | 处理时间 |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 时间戳（`trg_shop_ratings_updated_at`） |

约束与索引：`uq_shop_ratings_shop_user UNIQUE (shop_id, user_id)`（同一用户同店仅一条有效记录）；`idx_shop_ratings_shop_status_created (shop_id, status, created_at DESC)`、`idx_shop_ratings_user (user_id, created_at DESC)`、`idx_shop_ratings_status (status, created_at DESC)`。

### 2. `admin_shop_ratings` 管理员平台测评

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 平台测评 ID |
| `shop_id` | `INT` | NOT NULL, FK → `shops(id)` CASCADE | 店铺 |
| `admin_id` | `UUID` | NOT NULL, FK → `profiles(id)` CASCADE（Supabase 同时 FK → `auth.users(id)`，`fk_admin_shop_ratings_admin_auth_user`） | 测评管理员 |
| `score` | `NUMERIC(2,1)` | NOT NULL, `CHECK (score >= 1 AND score <= 5)`、`CHECK (score * 2 = floor(score * 2))` | 1–5 分；数据库结构保持不变，v0.9.0 后端接口仅接受 1–5 整数（历史半星数据按整数桶统计展示） |
| `comment` | `TEXT` | NOT NULL, DEFAULT `''`, `CHECK (char_length(comment) <= 1000)` | 测评说明 |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 时间戳（`trg_admin_shop_ratings_updated_at`） |

约束与索引：`uq_admin_shop_ratings_shop_admin UNIQUE (shop_id, admin_id)`（同一管理员同店仅一条平台测评）；`idx_admin_shop_ratings_shop (shop_id, updated_at DESC)`。平台测评与 `shop_ratings` 分表存储，管理员接口不能修改 `shop_ratings.score`。

### 3. `shop_rating_audit` 评分审计

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 审计 ID |
| `shop_id` | `INT` | NOT NULL, FK → `shops(id)` CASCADE | 店铺 |
| `rating_id` | `INT` | NULL | 评分 ID（平台测评操作与部分操作为 `NULL`） |
| `operator_id` | `UUID` | NULL, FK → `profiles(id)` SET NULL（Supabase 同时 FK → `auth.users(id)`） | 操作人 |
| `operator_role` | `VARCHAR(20)` | NOT NULL, DEFAULT `'admin'` | 操作角色（`admin / super_admin / user`） |
| `action` | `VARCHAR(50)` | NOT NULL | 操作类型：`create / update / user_delete / hide / delete / restore / admin_rating_create / admin_rating_update / admin_rating_delete` |
| `old_score` | `NUMERIC(2,1)` | NULL | 操作前评分 |
| `new_score` | `NUMERIC(2,1)` | NULL | 操作后评分 |
| `reason` | `TEXT` | NOT NULL, DEFAULT `''` | 原因（管理员操作必填） |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 操作时间 |

索引：`idx_shop_rating_audit_shop (shop_id, created_at DESC)`、`idx_shop_rating_audit_rating (rating_id, created_at DESC)`、`idx_shop_rating_audit_operator (operator_id, created_at DESC)`。

### 4. `admin_operation_logs` 管理操作日志

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `SERIAL` | PK | 日志 ID |
| `admin_id` | `UUID` | NULL, FK → `profiles(id)` SET NULL（Supabase 同时 FK → `auth.users(id)`） | 操作管理员 |
| `action` | `VARCHAR(60)` | NOT NULL | 动作（榜单创建 / 编辑 / 发布 / 下架、帖子置顶 / 取消置顶 / 加精 / 取消加精 / 隐藏 / 恢复 / 删除、用户禁言 / 解禁 / 封禁 / 解封 / 评分权限等） |
| `target_type` | `VARCHAR(30)` | NOT NULL | 对象类型（`ranking / post / user / shop` 等） |
| `target_id` | `VARCHAR(64)` | NULL | 对象 ID（整型 ID 以字符串存储，支持 UUID 用户） |
| `reason` | `TEXT` | NOT NULL, DEFAULT `''` | 原因（管理操作必填） |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 操作时间 |

索引：`idx_admin_operation_logs_created (created_at DESC)`、`idx_admin_operation_logs_target (target_type, target_id)`。迁移对已存在的旧结构会重命名为新列（`operator_id → admin_id`、`entity_type → target_type`、`entity_id → target_id`）并补齐缺失列，仅保留新列结构（`operator_role / detail` 不再保留）。

### 4.1 `user_admin_status` 用户账号状态（v0.9.0 修订）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `user_id` | `UUID` | PK, FK → `profiles(id)` CASCADE | 用户 ID |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'active'`, `CHECK IN ('active','muted','banned')` | 账号状态；`muted` 到期后按 `active` 处理 |
| `rating_allowed` | `BOOLEAN` | NOT NULL, DEFAULT `TRUE` | 是否允许评分（与 `profiles.can_rate` 同时生效） |
| `muted_until` | `TIMESTAMPTZ` | NULL | 禁言到期时间（为空表示管理员手动禁言，不自动解除） |
| `reason` | `TEXT` | NOT NULL, DEFAULT `''` | 最近一次处理原因 |
| `updated_by` | `UUID` | NULL, FK → `profiles(id)` SET NULL | 操作管理员 |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | 更新时间 |

索引：`idx_user_admin_status_status (status, updated_at DESC)`。无记录时视为 `active / rating_allowed = TRUE`；所有写操作先要求原因并写入 `admin_operation_logs`。账号状态检查在服务端（发帖 / 评论 / 评分 / 投票 / 私信 / 登录）、JWT 守卫（封禁）与 RLS（`is_account_write_allowed / is_account_rating_allowed`）多层生效。

### 5. 既有表增强（v0.9.0）

- `profiles.can_rate BOOLEAN NOT NULL DEFAULT TRUE`：限制严重违规账号评分权限（`false` 时评分写接口返回 403）。
- `profiles.last_login_at TIMESTAMPTZ NULL`：最近登录时间（注册 / 登录 / 刷新会话时后端更新，用于后台用户列表展示）。
- `reviews.nickname` 默认值改为 `''`（不再写入「匿名同学」；v0.9 起评价展示以登录账号昵称为准）。
- 触发器 `trg_profiles_role_guard`（`enforce_profile_role_db_only`）：阻止 `anon / authenticated` 通过 PostgREST 修改 `profiles.role`，管理员角色只能由数据库配置；前端注册 / 资料更新 DTO 不含 `role / status`。
- 账号写入函数：`is_account_write_allowed(uid)`（能否发帖 / 评论 / 投票 / 私信）与 `is_account_rating_allowed(uid)`（能否评分，需 `profiles.can_rate` 且 `user_admin_status.rating_allowed`）用于 RLS 策略。
- `shops.view_count INT NOT NULL DEFAULT 0`：公开详情访问计数（后端 `UPDATE shops SET view_count = view_count + 1` 增量更新，用于人气榜，不覆盖店铺数据）。
- `posts.pin_expires_at TIMESTAMPTZ NULL`：帖子置顶有效期；过期自动取消置顶。
- `rankings.type VARCHAR(30) NOT NULL DEFAULT 'manual'`（`chk_rankings_type CHECK (type IN ('manual','high_score','popular','recent_good','editor_pick'))`）、`rule_config JSONB NOT NULL DEFAULT '{}'::jsonb`、`calculation_note TEXT NOT NULL DEFAULT ''`；索引 `idx_rankings_type_status (type, status)`；既有榜单行默认 `manual` 保留原条目与展示，新榜单默认 `high_score` 且禁止新建 `manual`。

### 6. v0.9.0 RLS 配置

> 仅在 Supabase `anon / authenticated` 角色与 `auth.users / auth.uid()` 存在时执行（本地普通 PostgreSQL 自动跳过），与 `server/sql/schema.sql` 末尾 RLS 块保持一致。

| 表 | 授权 | 策略要点 |
|---|---|---|
| `shop_ratings` | `anon`：`SELECT`；`authenticated`：`SELECT / INSERT / DELETE`，列级 `UPDATE(score, review, status, hidden_reason, handled_by, handled_at, updated_at)` | `anon` 仅可读 `status='active'` 且店铺 `published`、分类 `active` 的评分；`authenticated` 可读公开 active 评分 / 自己的记录 / 管理员读全部；`INSERT` 强制 `user_id = auth.uid()`、`status='active'`、`hidden_reason=''`、`handled_by / handled_at IS NULL`、`profiles.can_rate = TRUE` 且店铺公开；`UPDATE` 仅本人且当前 `status='active'`，`WITH CHECK` 强制保持 `user_id = auth.uid()`、`status='active'` 且无处理字段（普通用户无法改状态或原因）；`DELETE` 仅本人且 `status='active'`；管理员 `is_admin()` 拥有 `ALL` 策略可隐藏 / 删除 / 恢复 |
| `admin_shop_ratings` | `anon`：`SELECT`；`authenticated`：`SELECT / INSERT / UPDATE / DELETE` | 公开可读公开店铺的平台测评或管理员读全部；写操作仅 `is_admin()` 匹配（`admin_shop_ratings_admin_all`），普通用户即使有表级授权也无匹配策略 |
| `shop_rating_audit` / `admin_operation_logs` | `authenticated`：`SELECT / INSERT`；`anon` 无权限 | 仅管理员 `is_admin()` 可读、可写；普通用户无法伪造审计或操作日志 |
| `user_admin_status` | `authenticated`：`SELECT / INSERT / UPDATE / DELETE`（仅配套管理员策略） | 本人或管理员可读；仅管理员 `is_admin()` 可写，普通用户无法自行解除禁言 / 封禁或恢复评分权限 |
| `messages` | 删除 `messages_admin_all` 策略 | 管理员不能通过 PostgREST 读取他人私信正文（仅可作为会话参与者读取自己参与的会话）；私信内容仅会话双方可见，管理后台举报处理返回脱敏说明 |
| `profiles` | 撤销 `UPDATE (can_rate)`、`UPDATE (role)`；触发器 `trg_profiles_role_guard` | 普通用户不能通过 PostgREST 修改评分权限与角色，管理员角色只能由数据库配置 |
| `posts / post_comments / post_likes / votes / vote_records / messages` | 重建写入策略 | 写操作额外要求 `is_account_write_allowed(auth.uid())`，被禁言 / 封禁用户无法通过 PostgREST 发帖、评论、点赞、投票或发送私信 |
| `shop_ratings` | 写入策略额外要求 `is_account_rating_allowed(auth.uid())` | 被禁止评分账号无法通过 PostgREST 新增 / 修改评分 |
| `posts` | 触发器 `trg_posts_moderation_guard`（`enforce_post_moderation_fields`） | `current_user IN ('authenticated','anon') AND NOT is_admin()` 时禁止新增 / 修改 `is_pinned / is_featured / pin_expires_at / status`（普通用户无法通过 PostgREST 置顶、加精或改状态）；管理员通过 `is_admin()` 不受限制 |

- 验证脚本：`server/scripts/rls-v0_9_0-test.py`（自建临时库 + 模拟 `auth` schema，57 项断言全部通过，含评分举报 RLS、账号状态 / 禁言 / 评分权限 / 角色保护 / 管理员操作日志新结构）；v0.8 RLS 回归 `server/scripts/rls-v0_8_0-test.py`（47 项通过）。

### 6.1 评分举报（v0.9.0 扩展）

- `reports.target_type` 约束扩展为 `('post', 'comment', 'message', 'rating')`，新增部分索引 `idx_reports_target_rating (target_type, target_id) WHERE target_type = 'rating'`。
- `reports_insert_own` RLS 策略增加 `rating` 分支：登录用户仅可举报公开店铺（`status = 'published'`、分类 `active`）下他人（`sr.user_id <> auth.uid()`）的 `active` 评分；不能举报自己的评分、隐藏 / 删除评分或非公开店铺评分。
- 管理员隐藏 / 删除评分或用户删除自己的评分时，对应的 `pending` 评分举报自动标记为 `resolved`。

### 7. 本地迁移与数据保护验证

- 备份：`server/scripts/backup-db.sh` 支持 `DATABASE_URL` 或 `PGHOST / PGPORT / PGUSER / PGDATABASE / PGPASSWORD`，输出 `server/backups/campus-food-before-migration-<时间>.dump`（已 gitignore）。
- 本地验证库 `campus_food_v090_test`：旧版 schema + seed + 既有数据（profiles / 店铺 / 旧榜单 / 帖子 / 评论 / 旧评价 / favorites）先备份（生成 dump）→ 连续执行迁移 SQL 两次均成功 → 旧数据行数保持不变；全新库 `campus_food_v090_fresh` 直接执行最新 `schema.sql` 成功。
- 生产升级顺序：**先备份** → Supabase SQL Editor 执行 `20261229_v0_9_0_ratings_rankings.sql` → 再部署 v0.9.0 后端、管理后台与用户端（详见 `docs/deploy-status-v0.9.0.md`）。

## 四、初始化数据

- **账号与管理员（v0.6.0，Supabase Auth）**：
  - 用户与管理员统一通过 Supabase Auth 邮箱密码登录；密码与会话由 Supabase 管理，后端环境变量配置 `SUPABASE_URL`、`SUPABASE_ANON_KEY`（可选 `SUPABASE_JWT_SECRET` / `SUPABASE_JWT_AUD`）。
  - 注册接口只能创建 `role='user'` 的普通用户，不开放管理员注册；管理员在 Supabase Auth 注册/由控制台创建账号后，通过数据库配置角色：
    `UPDATE profiles SET role = 'super_admin' WHERE id = '<auth user uuid>';`
  - 历史 `admins` 表与 bcrypt 哈希保留但不再使用，`npm run seed` 不再创建管理员，`.env` 中的 `ADMIN_USERNAME / ADMIN_PASSWORD / JWT_SECRET` 已废弃。
  - 生产环境若开启 Supabase 邮箱验证，登录前需先完成邮箱验证（注册接口会返回 `requiresEmailConfirmation: true`）。
- **分类**：8 个种子分类，`status='active'`；由 `npm run seed` 写入，线上也可在管理后台创建。
- **示例店铺**：`server/data/sample-shops.json`（与仓库根 `data/sample-shops.json` 相同）的 10 家店铺导入 `shops` / `dishes`，其中 8 家 `published`、1 家 `pending`、1 家 `offline`；线上可不导入，直接在管理后台新增。
- **榜单**：不写入种子数据；由管理后台「榜单管理」创建，发布前需添加至少一个已通过审核的店铺。
- **评价与投票**：不写入种子数据；由用户端提交（v0.4.0），管理后台「评价与投票」页查看与管理。测试脚本产生的数据会自动清理。
- Seed 执行：`cd server && npm run seed`（幂等：已存在则跳过，不覆盖后台修改）。

## 五、JSON ↔ 数据表映射（v0.1 兼容）

| v0.1 JSON 字段 | v0.3 表字段 | 说明 |
|---|---|---|
| `name` / `location` / `price` / `rating` / `businessHours` / `description` / `imageUrl` / `tags` | `shops.*` | snake_case 映射 |
| `category`（中文名） | `categories.id` | 按名称匹配；不存在时自动创建（`active`，`sort=99`） |
| `recommendedDishes[]` | `dishes` | 按数组顺序写 `sort`，`price=0`、`description=''` |
| `status` | `shops.status` | 原值 `pending` / `published` / `rejected` / `offline`，缺省 `pending` |
| `reviewNote` / `reviewedAt` / `reviewedBy`（v0.3 导出） | `shops.review_note` / `reviewed_at` / `reviewed_by` | 仅管理端导出包含；导入时不信任 `id` |
| `id` | —（忽略） | 使用数据库自增主键；导出时使用数据库 ID |

> 评价（`reviews`）与投票（`votes`）属于用户端运行时数据，不参与 v0.1 JSON 导入导出。

## 六、只读过滤与安全规则

- **公开接口（v0.7.0 更新）**在 Service 层强制：
  - `/api/shops`、`/api/shops/:id`：`shops.status = 'published'` 且所属分类 `status = 'active'`；其他状态一律不返回（详情 404）；新提交店铺默认 `pending`，不会出现在公开接口。
  - `/api/posts`、`/api/posts/:id`：只返回 `posts.status = 'published'`；`/api/posts/:id/comments` 只返回 `post_comments.status = 'published'` 且所属帖子正常；`/api/votes`、`/api/votes/:id` 只返回 `votes.status = 'published'`；被管理员下架的帖子、评论、投票均返回 404 或从列表排除。
  - 公开接口返回的作者信息仅包含昵称与头像，不返回邮箱、角色等敏感字段；游客可浏览公开店铺、榜单、帖子与评论。
  - `/api/rankings`、`/api/rankings/:id`：`rankings.status = 'published'`；详情仅返回 `published` 且分类 `active` 的店铺条目，按 `ranking_items.sort ASC, id ASC` 排序，未发布 / 不存在返回 404；列表的 `itemCount` 只统计公开可见条目。
  - `/api/shops/:id/reviews`（GET / POST）、`/api/shops/:id/vote`（POST / DELETE）：店铺必须 `published` 且分类 `active`，否则 404「店铺不存在或已下架」；评价列表仅返回 `status = 'published'` 的评价，按 `created_at DESC, id DESC` 分页；公开接口不返回 `deviceId`、`status` 字段。
  - 店铺公开统计字段：`voteCount`（累计票数）、`todayVoteCount`（今日票数，Asia/Shanghai 自然日）、`reviewCount`（展示中评价数）、`reviewAvg`（展示中评价平均分，保留 1 位小数，无评价为 `0`）；详情接口传合法 `?deviceId=` 时额外返回 `hasVotedToday`。
  - 不信任任何前端传入的 `status` 参数。
- **评价 / 投票写入限制**（Service 层 + 数据库约束）：
  - `deviceId` 必须匹配 `^[A-Za-z0-9_-]{8,64}$`，不合法返回 400；同一设备每日对同一店铺最多 1 条评价（服务层按 Asia/Shanghai 自然日校验），每天最多 1 票（唯一约束 `uq_vote_shop_device_date` 兜底，并发冲突 `23505` 转 400）。
  - 评价 `rating` 1–5 整数、`content` 去除首尾空白后非空且 ≤300 字符、`nickname` ≤20 字符（v0.9 修订起旧接口评价昵称按当前登录账号 `profiles.nickname` 写入，不再回落「匿名同学」）；管理端回复 ≤300 字符，空字符串清除回复并置 `replied_at = NULL`。
  - 投票日期 `vote_date` 由服务端按 Asia/Shanghai 计算写入，不信任客户端；取消投票仅删除今日记录。
- **管理接口**（`/api/admin/**`、`/api/upload`、`/api/auth/profile`、`/api/auth/change-password`）：全局 `JwtAuthGuard` 校验 Supabase JWT + `RolesGuard` 校验 `profiles.role`，无有效 Bearer Token 返回 401；普通用户访问管理接口返回 403；管理员角色仅由数据库配置，前端隐藏按钮不替代后端校验。
- **用户接口（v0.7.0 更新）**：`POST /api/shops`、`GET /api/shops/my-submissions`、`/api/favorites/**`、`POST /api/posts`、`PATCH /api/posts/:id`、`DELETE /api/posts/:id`、`POST /api/posts/:id/like`、`DELETE /api/posts/:id/like`、`POST /api/posts/:id/comments`、`DELETE /api/comments/:id`、`POST /api/votes`、`POST /api/votes/:id/options/:optionId`、`POST /api/reports`、店铺评价提交 `POST /api/shops/:id/reviews`、店铺人气投票 `POST/DELETE /api/shops/:id/vote` 均必须登录；提交店铺强制 `pending / source=user / submitted_by=当前用户`；帖子 / 评论编辑删除仅限本人（评论管理员亦可删除）；投票以 `(user_id, vote_id)` 唯一约束防重复；「我的帖子」`GET /api/posts/mine` 只返回当前用户数据；收藏按 `user_id=auth.uid()` 隔离；举报强制 `reporter_id=当前用户 / status=pending`。
- **Supabase RLS（v0.7.0）**：后端使用 postgres 连接（受信边界，服务层仍强制过滤）；PostgREST 的 `anon / authenticated` 通过 RLS 获得最小权限：
  - 游客只读 `published` 店铺 / 榜单 / 评价 / 帖子 / 评论 / 点赞 / 投票 / 选项与 `active` 分类；隐藏状态内容一律不可读；
  - 普通用户仅能写自己的数据：帖子 / 评论 / 点赞 / 投票 / 选项 / 投票记录 / 举报均强制 `user_id` / `author_id` 或 `reporter_id = auth.uid()`，帖子与评论插入时强制 `status='published'`、`author_id = auth.uid()`、`author_name = btrim(本人 profiles.nickname)` 且只能关联公开帖子；`post_likes (user_id, post_id)`、`vote_records (user_id, vote_id)` 唯一约束防重复；`vote_records` 与 `reports` 只允许读取自己的记录或管理员读取全部；`shop_votes` 仅管理员可访问；
  - 管理员由 `public.is_admin()` 判定后可全量管理店铺 / 榜单 / 评价 / 审核记录 / 帖子 / 评论 / 投票 / 举报；`profiles.role` 不对 `anon / authenticated` 授予 UPDATE 列权限，防止提权；
  - RLS 测试脚本：`server/scripts/rls-test.py`（v0.7.0 共 79 项断言，含 `author_id` / `author_name` 防伪造）。
- **设备标识脱敏与不泄露**：公开接口不返回 `deviceId`；管理端评价列表对 `deviceId` 脱敏为「首 4 位 + `****` + 末 4 位」（长度 ≤8 时仅返回 `****`）；日志与错误响应不输出原始设备标识。
- **不返回敏感字段**：所有查询排除密码哈希与密钥；用户对象统一序列化为 `{ id, nickname, avatarUrl, role, email, createdAt, updatedAt }`（仅本人接口返回 `email`）；公开接口不返回 `submittedBy / reviewedBy / reviewHistory` 等内部字段；错误响应不返回堆栈、`SUPABASE_ANON_KEY`、`SUPABASE_JWT_SECRET`、数据库连接信息。
- **私信 / 关注 / 认领（v0.8.0）**：普通用户仅可访问自己参与的会话与消息、自己的关注关系 / 认领申请 / 通知；`sender_id / follower_id / applicant_id` 由后端按 `auth.uid()` / 登录用户生成；私信仅文本且不可向自己发送；禁止关注自己；一店仅一个 `approved` 认领；商家仅可维护已认领店铺基础字段且不能访问管理接口；管理员仅可在举报处理中查看被举报私信；违规私信经 `POST /api/reports (targetType=message)` 流程处理；公开个人主页与关注 / 粉丝列表允许游客查看。
- **评分 / 测评 / 榜单 / 帖子管理 / 用户管理（v0.9.0，含修订版）**：
  - 关闭匿名展示：帖子 / 评论 / 评分 / 评价统一显示 `profiles.nickname`（未设置显示「未设置昵称」），不返回或展示「匿名用户 / 匿名同学」；前端 `author_name / author_id` 被忽略 / 拒绝；未设置昵称不能发布并提示完善资料；不公开手机号、邮箱、密码与登录凭证。
  - 公开评分 / 评价 / 平台测评只返回 `published` 且分类 `active` 店铺且 `shop_ratings.status = 'active'` 的记录，平均分 / 人数 / 星级分布实时计算；无有效评分时 `averageScore / averageRating / user_rating = null`、人数为 0，不得以 `0.0` / 默认分 / 模拟分或平台测评代替，前端显示「暂无评分」；无有效评分店铺不进入高分榜。
  - 评分写接口必须登录且仅能操作本人记录，前端只能提交 `score / review`（`rating / ranking / author_name` 被 DTO 白名单拒绝）；`shop_ratings (shop_id, user_id)` 唯一，`admin_shop_ratings (shop_id, admin_id)` 唯一且与用户评分分开存储；管理员不能修改用户评分分值，隐藏 / 删除 / 恢复必须填写原因并写入 `shop_rating_audit`，管理后台删除二次确认，处理结果发送站内通知。
  - 账号状态：`user_admin_status` + `profiles.can_rate` 限制评分权限；禁言 / 封禁用户不能发帖、评论、评分、投票、发私信，封禁用户不能登录；管理操作必须填写原因并记录管理员、时间、类型与处理说明；历史内容默认保留；普通用户访问管理接口 403、未登录 401；管理员不能改用户密码、不能查看私信正文、不能导出用户敏感数据。
  - 榜单：公开榜单只返回 `published` 榜单与 `published` 店铺，自动榜单由后端按 `rule_config` 实时计算 `rank / score`，评分人数不足或无有效评分的店铺不进入高分榜，禁止手动指定第一名，平台测评计入高分榜时公开 `calculation_note`；帖子置顶支持有效期并自动过期，隐藏 / 删除自动取消置顶，操作写入 `admin_operation_logs`（新列 `admin_id / action / target_type / target_id / reason / created_at`）。
- **统一响应**：`{ code, message, data }`；成功 `code=0`，失败 `code` 为 HTTP 状态码（400 参数错误 / 401 未登录 / 403 权限不足 / 404 资源不存在 / 409 重复数据 / 500 服务器错误）。
- **上传约束**：`image_url` / `cover_image` 仅存上传接口返回的 URL；文件落盘在 `server/uploads/`，经 `/uploads/` 静态访问。
- **备份**：本地部署用 `pg_dump` 每日备份 + `server/uploads/` 归档；Supabase 免费版不提供可靠自动备份，需定期在管理后台「数据」页导出 JSON，并可用 `pg_dump` 手动备份；`/api/admin/data/import` 恢复（按 `id` 更新、无 `id` 新增，重复 `name` 覆盖开关）。
- **云端连接（Supabase）**：优先使用 `DATABASE_URL`（Session Pooler / Direct，`?sslmode=require`）；远程地址默认开启 SSL（`rejectUnauthorized: false`），可通过 `DB_SSL=false/true` 显式覆盖。完整步骤见 `docs/deploy-free.md`。

---

## 七、v0.9.0 增量 · 功能聚合与消息提醒

迁移文件：`server/sql/migrations/20261229_v0_9_0_notifications_realtime.sql`（单事务、可重复执行；执行前必须先备份：`server/scripts/backup-db.sh` 或 `pg_dump -Fc`）。仅新增列 / 表 / 索引 / RLS 策略，不删除、不覆盖现有店铺、榜单、账号、帖子、评论、评价、私信与通知数据。

### 1. `notifications` 增量字段

| 列 | 类型 | 说明 |
|---|---|---|
| `event_key` | `VARCHAR(160) NULL` | 事件去重键；与 `user_id + type` 组成部分唯一索引 `uq_notifications_event (user_id, type, event_key) WHERE event_key IS NOT NULL`，同一事件只生成一条通知 |
| `related_uuid` | `UUID NULL` | UUID 关联对象（如关注通知关联关注者 `profiles.id`） |
| `extra` | `JSONB NOT NULL DEFAULT '{}'` | 跳转附加信息（`postId / commentId / shopId / claimId / ratingId / action` 等） |
| `read_at` | `TIMESTAMPTZ NULL` | 已读时间 |

新增索引：`idx_notifications_user_type_created (user_id, type, created_at DESC)`、`idx_notifications_user_read (user_id, is_read) WHERE is_read = FALSE`。现有通知数据保持不变。

### 2. `notification_settings` 通知设置

`user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE`、`comment_enabled / like_enabled / reply_enabled / follow_enabled / merchant_claim_enabled / announcement_enabled`（默认均 `TRUE`）、`created_at / updated_at`（触发器自动更新）。
账号处罚（`account_penalty`）与评价审核（`rating_review`）属于系统通知，不提供关闭字段，写入时不受通知设置限制。

### 3. `announcements` 社区公告

`id SERIAL PRIMARY KEY`、`title VARCHAR(120) NOT NULL`、`content TEXT NOT NULL`、`created_by UUID NULL REFERENCES profiles(id) ON DELETE SET NULL`、`recipient_count INT NOT NULL DEFAULT 0`、`created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`；索引 `idx_announcements_created (created_at DESC, id DESC)`。发布公告时同时向符合条件的用户写入 `notifications (type = 'announcement', related_type = 'announcement', event_key = 'announcement:<id>')`。

### 4. RLS 配置（Supabase `anon / authenticated`）

| 表 | RLS | 策略与权限 |
|---|---|---|
| `notifications` | 启用 | 仅 `authenticated` 可 `SELECT` 与 `UPDATE(is_read, read_at)`；`notifications_select_own` / `notifications_update_own_read` 限制 `user_id = auth.uid()`；`notifications_admin_all` 允许 `is_admin()` 查看发送记录；`anon` 无权限；普通用户不能直接 `INSERT` 伪造通知 |
| `notification_settings` | 启用 | `authenticated` 可 `SELECT / INSERT / UPDATE`，策略限制 `user_id = auth.uid()`；`notification_settings_admin_select` 允许管理员只读；`anon` 无权限 |
| `announcements` | 启用 | `authenticated` 可 `SELECT`（登录用户可看公告）；`announcements_admin_all` 仅管理员可写入；`anon` 无权限 |
| `conversations / conversation_participants / messages` | 启用 | 收紧私信：删除 `conversations_admin_all`、`conversation_participants_admin_all`、`messages_admin_all` 策略，管理员不能读取普通用户私信、会话与参与者；仅会话参与者可访问自己的会话与消息；`messages` 写入强制 `sender_id = auth.uid()` 且账号未被禁言 / 封禁 |

RLS 本地验证脚本：`server/scripts/rls-v0_9_0-messages-test.py`（23 项全部通过）。

## v0.9.2 增量 · 站内短信与测试账号删除

迁移文件：`server/sql/migrations/20261230_v0_9_2_messages_test_accounts.sql`（执行前备份；单事务、可重复执行；不删除现有数据）。

### 1. `profiles.is_test_account`

`BOOLEAN NOT NULL DEFAULT FALSE`，仅管理员可通过 `PATCH /api/admin/users/:id/test-account` 标记；部分索引 `idx_profiles_is_test_account (is_test_account) WHERE is_test_account = TRUE`。正式用户默认 `FALSE`，不允许物理删除。

### 2. `reports.handle_note`

`TEXT NOT NULL DEFAULT ''`，保存管理员处理举报时填写并向举报人展示的处理说明（不保存管理员内部备注）；`rejected` 必填、`resolved` 选填。

### 3. `rating_appeals` 评分申诉

`id / rating_id / user_id / reason / status (pending|approved|rejected) / review_note / handled_by / handled_at / created_at / updated_at`；`uq_rating_appeals_pending (rating_id) WHERE status = 'pending'` 保证同一评价同时仅一个待处理申诉；`updated_at` 触发器。通过后恢复 `shop_ratings.status = 'active'`，失败 / 驳回原因写入 `review_note`，结果写入 `notifications (type = 'rating_appeal')`。

### 4. `account_deletion_logs / account_deletion_backups`

- `account_deletion_logs`：`admin_id / target_user_id / target_nickname / target_role / mode (single|batch) / reason / impact JSONB / created_at`，记录管理员、目标账号、处理方式、原因、影响摘要与时间；与 `admin_operation_logs`、`notifications` 分别保存。
- `account_deletion_backups`：`log_id / target_user_id / snapshot JSONB / created_at`，删除前在事务内保存账号资料、登录账号、帖子、评论、评分、申诉、点赞、收藏、通知、通知设置、举报、会话与私信、关注、认领、投票等快照；仅后端服务可访问。

### 5. RLS 配置（Supabase `anon / authenticated`）

| 表 | RLS | 策略与权限 |
|---|---|---|
| `rating_appeals` | 启用 | 仅 `authenticated` 可 `SELECT / INSERT`；`rating_appeals_select_own / rating_appeals_insert_own` 限制 `user_id = auth.uid()`；`rating_appeals_admin_select / rating_appeals_admin_update` 仅 `is_admin()`；`anon` 无权限 |
| `account_deletion_logs` | 启用 | 仅 `account_deletion_logs_admin_select` 允许管理员 `SELECT`；`anon / authenticated` 不能写入 |
| `account_deletion_backups` | 启用 | 对 `anon / authenticated` 全部 `REVOKE`，仅后端服务可读写 |

### 6. 站内短信分类（`notifications`）

- 互动：`comment / like / reply / follow / follow_post`；
- 站内短信：`shop_review / merchant_claim / shop_claim / report_result / rating_review / rating_moderation / rating_appeal / account_penalty / announcement`；
- 结构化字段保存在 `extra`：`itemType / itemTypeLabel / status / result / reason / relatedLabel / detailPath / detailLabel`；事件去重沿用 `uq_notifications_event`。

## v0.9.3 增量 · 社区投票举报

迁移文件：`server/sql/migrations/20261230_v0_9_3_poll_reports.sql`（执行前备份；单事务、可重复执行；不删除旧的 `votes / vote_options / vote_records` 与现有帖子、评论、店铺、评价数据）。

### 1. 新增表

- **`polls`**：`id / post_id / user_id / title / status (published|hidden) / created_at / updated_at`；索引 `post_id`、`(status, created_at DESC)`、`user_id`。
- **`poll_options`**：`id / poll_id (FK polls ON DELETE CASCADE) / text / sort / created_at`；索引 `(poll_id, sort, id)`。
- **`poll_votes`**：`id / poll_id / option_id / user_id / created_at`；唯一约束 `(user_id, poll_id)`；索引 `poll_id`、`option_id`。
- **`poll_reports`**：`id / poll_id (FK polls ON DELETE SET NULL) / option_id (FK poll_options ON DELETE SET NULL) / target_type (poll|option|post|comment) / target_id / reporter_id / reason_type / reason / status (pending|accepted|resolved|rejected) / handle_note / handled_by / handled_at / target_snapshot JSONB / created_at / updated_at`。
  - 部分唯一索引 `uq_poll_reports_active_user_target (reporter_id, target_type, target_id) WHERE status IN ('pending','accepted')`：同一用户对同一对象仅一条有效举报。
  - 约束 `chk_poll_reports_reason`：`reason_type = 'other'` 时必须填写说明。
  - 索引 `(status, created_at DESC, id DESC)`、`poll_id`、`(reporter_id, created_at DESC)`、`(target_type, target_id)`。
  - `target_snapshot` 保存举报时的投票标题、选项内容、帖子 / 评论快照；删除投票或选项后仍保留历史工单展示。
  - 举报工单、管理员操作日志（`admin_operation_logs`）与站内短信（`notifications`）分别保存。

### 2. 旧数据兼容

已有 `votes / vote_options / vote_records` 表与数据不删除、不改写；迁移事务内将旧投票数据按原 ID 幂等复制到 `polls / poll_options / poll_votes`（`ON CONFLICT DO NOTHING`），并重置序列。

### 3. RLS 配置（Supabase `anon / authenticated`）

- `polls`：游客仅可读 `published`；登录用户可读 `published` 与自己的投票；仅本人可写自己的投票；管理员全部。
- `poll_options`：游客仅可读公开投票的选项；本人 / 管理员可写。
- `poll_votes`：`anon` 无写权限；登录用户仅可读自己的投票记录、仅可为公开投票插入自己的投票；管理员全部。
- `poll_reports`：`anon` 无权限；`authenticated` 仅可 `SELECT` 自己的举报（`reporter_id = auth.uid()`），`INSERT` 必须满足 `reporter_id = auth.uid() AND status = 'pending' AND handle_note = '' AND handled_by IS NULL AND handled_at IS NULL`（不能伪造状态、处理结果或管理员字段）；管理员通过 `public.is_admin()` 可查看与更新全部。

## v0.9.4 增量 · 评分汇总预计算与索引（性能）

迁移文件：`server/sql/migrations/20261230_v0_9_4_perf_rating_stats_indexes.sql`（执行前备份；可重复执行；不删除或改写业务数据）。

### 1. `shop_rating_stats`（评分汇总预计算）

`shop_id`（主键，FK `shops` ON DELETE CASCADE）/ `rating_count` / `average_score NUMERIC(4,2)` / `distribution JSONB`（1–5 星桶计数）/ `updated_at`。

- 由 `trg_shop_ratings_stats`（`shop_ratings` 的 AFTER INSERT / UPDATE / DELETE）调用 `refresh_shop_rating_stats(shop_id)` 增量维护；
- 迁移内对全部店铺执行一次回填，保证历史数据一致；
- 店铺列表、店铺详情、评分汇总接口改为读取该表，避免每次请求对 `shop_ratings` 做 `COUNT + AVG + GROUP BY`。

### 2. 新增索引

| 索引 | 表 | 用途 |
|---|---|---|
| `idx_notifications_user_read_type` | `notifications (user_id, is_read, type) WHERE is_read = FALSE` | 未读分组统计 |
| `idx_notifications_user_type_created_at` | `notifications (user_id, type, created_at DESC)` | 按类型分页 |
| `idx_messages_unread_sender` | `messages (conversation_id, sender_id, is_read) WHERE is_read = FALSE` | 私信未读数 |
| `idx_shop_votes_shop_date` | `shop_votes (shop_id, vote_date)` | 今日人气票统计 |
| `idx_reviews_shop_status` | `reviews (shop_id, status)` | 店铺评价聚合 |
| `idx_poll_reports_status_poll` | `poll_reports (status, poll_id) WHERE status IN ('pending','accepted')` | 待处理投票举报 |
| `idx_rating_appeals_status_created` | `rating_appeals (status, created_at DESC)` | 待处理评价申诉 |
| `idx_post_likes_post` | `post_likes (post_id)` | 帖子点赞数 |
| `idx_post_comments_post_created_pub` | `post_comments (post_id, created_at ASC) WHERE status = 'published'` | 帖子评论列表 |

### 3. 说明

- 线上诊断显示单次 SQL 执行多在 0.1ms 内、仅 13 个共享块命中，说明「慢」主要来自**远程数据库往返（约 180ms/次）**与**每请求多次串行查询**，而非缺索引或全表扫描；
- 业务表数据量很小（店铺 17 行、帖子 2 行），PostgreSQL 选择顺序扫描是正确决策；本次索引主要覆盖数据量增长后的高频过滤条件；
- RLS 对后端连接不生效（后端使用表 owner 角色，绕过 RLS），逐行校验不是本次慢的原因；RLS 仍只作用于 Supabase `anon / authenticated` 客户端直连场景。

## v0.9.5 增量 · 帖子板块

迁移文件：`server/sql/migrations/20261230_v0_9_5_post_boards.sql`（执行前备份；可重复执行；不删除现有帖子、评论、投票、店铺与评价数据）。

### 1. `post_boards`

`id / name(≤40) / description(≤200) / icon / sort_order / status(active|inactive) / require_approval / created_by / created_at / updated_at`。

- 唯一索引 `uq_post_boards_name`：`lower(btrim(name))` 保证名称不重复（中文按原样比较）；
- 索引 `idx_post_boards_status_sort (status, sort_order ASC, id ASC)` 支撑公开列表与发帖选项；
- `updated_at` 由既有触发器函数 `set_updated_at()` 维护。

### 2. `posts` 新增字段

- `board_id INT NULL` + 外键 `fk_posts_board → post_boards(id) ON DELETE SET NULL`；
- `board_name_snapshot VARCHAR(40) NOT NULL DEFAULT ''`：发帖时的板块名称快照，**历史帖子按快照显示**；
- 索引 `idx_posts_board_created (board_id, created_at DESC)`。

### 3. 数据兼容

迁移内若不存在任何板块，会创建默认板块「校园闲聊」并把历史帖子归入，同时写入名称快照；已有帖子、评论、投票、店铺与评价数据不做删除或内容改写。

### 4. RLS

`post_boards` 启用 RLS：`anon / authenticated` 仅能 `SELECT status='active'` 的板块（公开只看启用板块）；管理员通过 `public.is_admin()` 可查看全部；写入仅由后端服务（表 owner）完成。

## v0.9.6 增量 · 板块级发帖审核

迁移文件：`server/sql/migrations/20261230_v0_9_6_post_approval.sql`（执行前备份；可重复执行；不修改现有帖子状态与内容）。

- `posts` 新增 `review_note TEXT NOT NULL DEFAULT ''`（驳回原因 / 审核说明）、`reviewed_by UUID`（FK `profiles` ON DELETE SET NULL）、`reviewed_at TIMESTAMPTZ`；
- `posts_status_check` 约束扩展为 `published / hidden / pending / rejected`；
- 新增索引 `idx_posts_status_board_created (status, board_id, created_at DESC)` 支撑待审核队列与板块内审核状态查询；
- 审核与通知在服务层同一事务内完成：更新 `posts` 状态 + 写入 `notifications (type = 'post_review')`。

## v0.9.7 增量 · 统一审核中心

迁移文件：`server/sql/migrations/20261230_v0_9_7_review_center.sql`（执行前备份；单事务、可重复执行；不修改既有店铺 / 帖子 / 评论 / 投票 / 评分数据）。

- `dish_suggestions`：推荐菜建议（`shop_id / user_id / name / price / note / images / status / merged_into_id / review_note / reviewed_by / reviewed_at`），状态 `pending / approved / rejected / hidden / deleted / duplicate / merged`
- `avg_price_suggestions`：人均建议（`amount / note / evidence_count / images` + 同一状态集合与审核字段）
- `shop_edit_requests`：店铺修改申请（`payload JSONB` 仅名称 / 位置 / 人均 / 营业时间 / 简介 / 标签 + 同一状态集合与审核字段）
- `review_drafts`：审核草稿（`admin_id + scope` 唯一，`payload JSONB`）
- `review_reject_reasons`：常用驳回原因（按类型 `all / shop / dish / price / report / appeal / poll_report`，内置 9 条常用原因）
- `admin_operation_logs` 新增 `old_value / new_value JSONB`（记录操作人、对象、类型、原值、新值、原因与时间，不记录密码 / 手机号 / 邮箱 / 私信正文）
- `shops` 新增 `avg_price_source / avg_price_updated_by / avg_price_updated_at`（仅后台使用，公开接口不返回）
- `profiles.role` 取值扩展为 `user / reviewer / operator / admin / super_admin`，`is_admin()` 同步识别审核员与运营；审核员 / 运营仅能访问 `@Roles` 显式授权的审核中心接口
- 新表启用 RLS 并撤销 `anon / authenticated` 写权限，`review_reject_reasons` 仅管理员可读
