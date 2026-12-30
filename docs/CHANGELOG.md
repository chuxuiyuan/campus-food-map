# 版本更新说明

## v0.9.8 电脑版 / 手机版双端布局（2026-12-30）

- **图片加载优化**：上传接口用 sharp 统一压缩，输出最大宽 1200px 原图与 400px 缩略图（JPEG 82/78、WebP 80/78、PNG 无损压缩），文件名带 `_v1` 版本号；静态资源缓存 30 天不可变；新增 `cf-image` 组件（H5 `loading="lazy"`、固定宽高、占位图、加载失败提示、点击预览原图、缩略图失败自动回退原图）；发帖 / 上传店铺前端先校验 JPG/PNG/WebP 并在 H5 压缩到 1200px 再上传；旧图片保留原地址；数据库图片地址审计无 http / localhost；未新增接口与数据表（仅扩展上传响应字段）

- **双端入口**：新增电脑版页面 `/pages/pc/index|community|detail|create` 与 `/pc`、`/m` 入口页；根路径按屏幕宽度、UA 或用户选择进入对应版本，切换入口位于电脑版页头与手机端设置页
- **选择记忆**：布局选择写入 localStorage 与 Cookie（`campus_food_layout`），刷新与再次访问保持选择；从电脑版进入登录页不会被自动跳回
- **电脑版**：1200–1280 内容区 + 左侧导航 + 中间内容 + 右侧辅助栏；首页含搜索、高分店铺与社区入口；社区页左侧板块、中间帖子列表、右侧说明；店铺详情使用标签页（概览 / 推荐菜 / 评分与评价），推荐菜多列卡片
- **手机版**：保持单列布局与顶部导航、底部固定导航，不缩放电脑页面；店铺详情纵向卡片，推荐菜纵向排列
- **后台**：电脑端固定侧边栏 + 表格 + 审核详情；手机端隐藏搜索、日期与批量操作等复杂控件，显示「复杂筛选、批量操作与完整日志请在电脑端打开」提示
- **评分与人均文案**：评分交互（先选星级再提交、修改 / 取消 / 删除、单行按钮）在两端一致；无人均时统一显示「暂无人均」，无评分显示「暂无评分」
- **电脑版扩展**：新增电脑版榜单列表 / 榜单详情 / 收藏 / 消息（站内短信 + 私信）/ 我的评价，左侧导航与右栏快捷入口同步更新
- **电脑端布局优化**：抽出统一左侧导航组件（首页 / 社区 / 榜单 / 收藏 / 消息 / 板块 / 帖子详情始终显示）；社区改为「全部帖子 + 全站帖子排行（热帖 / 最新）+ 热门板块」，置顶帖单独展示；新增板块页与帖子详情页三栏；榜单 / 收藏 / 消息改为两栏并隐藏右侧栏；首页右栏仅保留快捷入口
- **社区板块调整**：电脑版社区首页不设板块分类入口（右栏保留热门板块，点击进入板块页）；手机版社区首页以气泡「板块分类」打开半屏选择面板；两端均支持热门推荐 / 关注 / 最新 / 最热标签，板块页支持返回与发帖预选当前板块；仅展示已发布帖子，空状态为暂无帖子 / 暂无板块；未新增接口与数据表
- **手机版社区同步**：手机版社区标签精简为推荐 / 最新 / 热门 / 关注，移除固定分类「美食分享 / 店铺讨论 / 求助」与编辑精选 / 热门讨论模块，帖子卡片与详情页标签改为所属板块；沿用 `GET /posts`、`GET /post-boards`，未新增接口与数据表
- **手机版板块选择面板**：删除单独的「板块分类」横幅，改为气泡筛选区首个气泡「板块分类」；点击在当前页弹出半屏板块选择面板（名称 / 简介 / 帖子数，含全部板块与当前选中态），选择后关闭面板并切换到对应板块帖子列表，点遮罩或关闭按钮返回社区页；气泡区上移居中并收紧与「推荐」标题的间距；仅展示已发布且未隐藏帖子，接口支持 `boardId` 时直接使用并保留前端兜底过滤

## v0.9.7 统一审核中心与评分交互（2026-12-30）

- **统一审核中心**：新增 `/admin/review` 队列，聚合新店铺、推荐菜、人均建议、店铺修改、举报、评价申诉与投票举报；支持类型 / 状态 / 店铺 / 提交时间 / 提交人 / 关键词筛选，批量通过 / 驳回 / 隐藏 / 标记重复，常用驳回原因、审核草稿、快捷键与「审核后跳到下一条」
- **店铺聚合审核页**：同一页面展示店铺信息、当前人均、待审核推荐菜、人均建议合并统计（条数 / 金额区间 / 最近提交 / 凭证数）、已通过内容、店铺修改、相关举报与审核历史；正式人均只能逐条确认，不自动取平均值
- **角色分级**：新增 `reviewer`（审核员）与 `operator`（运营）角色，审核员仅可通过 / 驳回 / 标记重复 / 合并，隐藏 / 删除 / 修改后通过 / 确认人均需运营及以上
- **发帖**：发帖页移除分类选择与标签，只保留板块并强制选择启用板块，前端只提交 `boardId`；历史帖子分类与板块信息保持不变
- **评分**：点击星级只记录选择不再立即提交；未选星级禁用按钮；提交成功显示星级与评价并切换为「修改评分」；新增「保存 / 取消」编辑态、防重复提交、失败保留输入；修改走 `PATCH /shops/:id/ratings/me`、删除走 `DELETE /shops/:id/ratings/me`，按钮文案改为「删除」「保存」并单行不换行
- **数据与审计**：迁移 `20261230_v0_9_7_review_center.sql` 新增三张待审表、审核草稿、常用驳回原因、日志原值 / 新值、店铺人均来源字段；审核在同一事务内更新状态、正式数据、操作日志与站内短信
- **评分卡片精简**：去掉标题、说明、计数器、状态行与字数等所有辅助小字，只保留星级、评价输入框与「提交评分 / 修改评分 / 保存 / 取消 / 删除」按钮；按钮收在卡片内、紧凑横向排列且单行不换行，窄屏不再溢出
- **通知**：审核结果写入 `suggestion_review` 站内短信，进入「消息 → 站内短信」，只显示店铺名称、事项类型、处理结果、原因、时间与详情入口

## v0.9.6 板块级发帖审核（2026-12-30）

- **发帖审核**：板块 `require_approval = true` 时新帖进入 `pending` 待审核，不进入公开列表、不推送粉丝通知；作者可在「我的帖子」看到「审核中」，详情页展示审核横幅，其他用户访问返回 404
- **审核队列**：管理后台社区管理新增待审核 / 已驳回筛选与「审核通过 / 驳回」操作；驳回必填原因（≤300 字）并作为作者可见的驳回原因
- **作者可改可重提**：`pending / rejected` 帖子作者可编辑，修改后自动重新进入审核；驳回帖在「我的帖子」显示原因与「修改」入口
- **通知与日志**：审核结果在同一事务写入 `post_review` 站内短信（进入「消息 → 站内短信」），并写入 `admin_operation_logs`（`post_approve / post_reject`）
- **数据**：迁移 `20261230_v0_9_6_post_approval.sql` 新增 `review_note / reviewed_by / reviewed_at`、扩展状态约束与待审核索引；执行前已备份生产库，未修改现有帖子数据

## v0.9.5 帖子板块（2026-12-30）

- **数据**：新增 `post_boards`（name / description / icon / sort_order / status / require_approval / created_by / 时间戳）与 `posts.board_id`、`posts.board_name_snapshot`；迁移内创建默认板块「校园闲聊」并把历史帖子归入（不改写内容）
- **历史帖子显示规则**：发帖时写入板块名称快照，板块改名后历史帖子继续显示**发帖时的原名**，新帖使用新名称；停用板块不影响历史帖子访问
- **用户端**：社区首页新增板块筛选（含帖子数），点击板块进入对应列表；帖子详情显示所属板块并可跳转；发帖/编辑必须选择启用中的板块，前端只提交 `boardId`，`boardName` 被全局白名单拒绝
- **管理后台**：新增「帖子板块」页面（暖调杂志风、Double-Bezel 卡片、线性 SVG 图标、非对称两栏）：新增 / 编辑名称、简介、图标、排序、启停、上下移动排序；删除前展示关联帖子数量并要求原因 + 二次确认；正在使用的板块只能停用（400）
- **权限与日志**：公开接口只返回 `status='active'` 板块（RLS 同步）；管理接口未登录 401、普通用户 403；新增 / 改名 / 启停 / 排序 / 删除均写入 `admin_operation_logs`
- **迁移**：`20261230_v0_9_5_post_boards.sql`（执行前已备份生产库，未删除现有帖子、评论、投票、店铺与评价数据）
- **板块主页**：新增 `pages/community/board`，展示板块图标 / 名称 / 简介 / 帖子数、板块内最新帖子分页列表、切换板块与「发帖到该板块」（自动预选板块）；帖子详情所属板块与社区筛选均跳转到该页
- **管理端板块筛选**：社区管理帖子列表新增「板块」列与板块筛选（`GET /api/admin/posts?boardId=`），便于按板块巡检内容
- **板块页增强**：板块主页支持板块内搜索、最新 / 热门排序、下拉刷新与触底加载、板块参与人数、首帖精选卡（置顶 / 精华标识）、板块不存在或已停用提示；社区首页选中板块后可一键进入板块主页

## v0.9.4 后端性能定位与优化（2026-12-29）

- **定位结论**：慢的主因是**远程数据库往返约 180ms/次**叠加**每请求 2–9 次串行查询**，其次是**无缓存**与**冷启动**（进程启动 / 空闲后重建连接）；而非缺索引、全表扫描或 RLS 逐行校验（后端连接为表 owner，绕过 RLS；实测单条 SQL 0.01–0.14ms、13 次缓冲命中）
- **可观测性**：`/health` 增加进程运行时长、数据库往返耗时、连接池配置、冷/热请求 p50/p95/平均响应字节与平均每请求 SQL 条数；新增 `GET /api/admin/diagnostics/metrics|pool`（仅管理员）；请求超过 800ms、SQL 超过 200ms 打印慢日志（不含参数）
- **优化**：店铺列表 / 分类 / 榜单 / 投票新增 30 秒进程内短缓存（写请求即失效）；店铺详情把评分汇总改为预计算表读取并与评价 / 统计查询并行，查询次数 9 → 8 且减少一次串行等待；`getShopStatsMap` 两个聚合改为并行
- **评分预计算**：新增 `shop_rating_stats` 与触发器，评分增删改实时维护，列表 / 详情 / 评分汇总不再实时 `COUNT + AVG`
- **连接池**：`DB_POOL_MAX` 默认 5 → 10，新增 `min=2`、`idleTimeoutMillis=30000`、`keepAlive`，减少远程库连接重建
- **索引**：新增通知未读分组、私信未读、店铺人气票、店铺评价、投票举报、评价申诉、帖子点赞与评论列表索引
- **图片**：上传静态资源增加 7 天强缓存响应头；单张上限保持 5MB（未接 CDN，建议后续接入）
- **前端**：启动时预热 `/health`；首页首次加载显示加载态；SSE 降级轮询 15s → 60s、未读兜底校准 60s → 180s，且页面隐藏时不轮询
- **迁移**：新增 `20261230_v0_9_4_perf_rating_stats_indexes.sql`（执行前已备份生产数据，不删除现有数据）
- **部署区域**：Railway 服务区域调整为 `ams`（europe-west4），与 Supabase `eu-west-1` 就近；`/health` 数据库往返耗时从约 180ms 降至 22.8ms，热请求服务端 p50 降至 2.7ms
- **区域固定**：新增 `server/railway.json`（`deploy.multiRegionConfig.ams`），后续部署自动沿用同区域；复测数据库往返 18–22ms，服务端 p95 159.9ms

## v0.9.3 社区投票举报与后台处理（2026-12-29）

- **用户举报**：新增 `POST /api/votes/reports` 与 `GET /api/votes/reports/mine`；支持举报投票、投票选项、所属帖子与投票评论；举报原因包含垃圾广告 / 虚假信息 / 违规内容 / 恶意诱导 / 人身攻击 / 其他；同一用户对同一对象仅一条有效举报，重复返回 `409`；游客不可投票或举报（`401`）
- **移动端**：投票详情新增「举报投票」、选项「举报」、所属帖子与投票评论「举报」入口与举报弹层；展示「我的举报」状态；仍为暖调杂志编辑风、Double-Bezel 卡片与线性 SVG 图标
- **管理后台**：新增「投票举报」页面与 `/api/admin/poll-reports`、`/api/admin/polls/*` 接口；可查看投票、选项、所属帖子、举报人与举报状态；支持受理 / 驳回（驳回必填原因）、隐藏 / 恢复投票、删除投票、删除单个选项、删除所属帖子；删除前展示影响范围、必填原因并二次确认；按钮采用低饱和危险色
- **事务与短信**：处理举报、隐藏 / 删除投票 / 选项 / 所属帖子在同一事务内更新举报工单并生成 `poll_report_result` 站内短信（含举报对象、处理结果、原因、时间与详情入口，进入「消息 → 站内短信」）；沿用 `event_key` 防重复；删除投票不删除所属帖子，删除选项同步清理该选项投票记录；所有处理写入管理员操作日志
- **数据库**：新增迁移 `server/sql/migrations/20261230_v0_9_3_poll_reports.sql`，新增 `polls / poll_options / poll_votes / poll_reports` 与 RLS（用户仅能查看自己的举报记录）；旧投票表与现有数据保留；迁移前已备份生产数据库

## v0.9.2 站内短信与测试账号删除（2026-12-29）

- **站内短信统一**：管理员完成店铺审核、商家认领、举报处理、评价隐藏 / 删除 / 恢复、评价申诉、账号处罚后由后端自动生成站内短信；互动（评论 / 点赞 / 回复 / 关注）与私信聊天分别归类；消息页分为「全部 / 互动 / 站内短信 / 私信」四 Tab
- **短信结构**：包含事项类型、状态、关联对象、处理结果、原因、时间与详情入口；新增 `GET /api/notifications/:id`（仅本人可见）；驳回必填原因，通过可填可选说明；重复操作去重不重复发送
- **未读与设置**：服务端返回 `interactionUnreadCount / systemUnreadCount`；支持单条已读、全部已读；底部消息图标显示未读总数，>99 显示 `99+`；站内短信与账号处罚等必要消息不可关闭，互动消息可在设置中开关
- **评价申诉**：新增 `rating_appeals` 表与用户申诉、管理员审核接口；通过恢复评价展示并重算评分，驳回必须填写原因
- **测试账号删除**：`profiles.is_test_account` 明确标记；仅管理员可删除测试账号，正式用户与管理员账号禁止删除；删除前展示账号资料与 10 项影响范围，必须填写原因并二次确认；事务内先备份快照与删除记录（`account_deletion_logs / account_deletion_backups`），再清理关联数据；存在正式内容时拦截并提示使用停用或注销；保留店铺、榜单与正式评价数据；支持批量删除与删除记录查询
- **管理后台**：店铺审核 / 认领 / 举报 / 评分 / 申诉 / 用户管理接入新接口与可选说明；成功提示「已通过站内短信通知用户」；新增评分申诉子 Tab、删除测试账号确认弹窗（低饱和危险色）与删除记录；暖调杂志编辑风与线性 SVG 图标
- **迁移与验证**：新增 `server/sql/migrations/20261230_v0_9_2_messages_test_accounts.sql`（执行前已备份生产数据，可重复执行，不删除现有消息与业务数据）；生产迁移后 `notifications / messages / shops / profiles` 等数据完整保留；三端构建通过

## v0.9.0 用户评分 / 平台测评 / 自动榜单 / 帖子管理与后台用户管理（2026-12-29）

> 当前版本：`v0.9.0`（`versionName v0.9.0` / `versionCode 900`）；在保留 v0.8.0 全部能力与既有数据的前提下新增以下内容。

### 功能聚合与消息提醒（当前 v0.9.0 增量 · 2026-12-29）

- **用户端四模块聚合**：整合为首页 / 社区 / 消息 / 我的；新增底部悬浮导航 `cf-tabbar`（Double-Bezel、1.5px 线性 SVG 图标、未读角标 >99 显示 `99+`、数字平滑增加、新通知图标轻提示）；首页保留店铺推荐 / 分类 / 榜单，社区含帖子 / 评论 / 点赞 / 收藏，消息含私信 / 通知 / 互动提醒，我的新增「我的评价」「关注」入口并保留商家认领
- **消息中心**：`pages/messages/index.vue` 改为私信 / 通知 / 互动提醒三 Tab，支持通知设置开关、单条已读、全部已读、点击跳转帖子 / 店铺 / 评价 / 认领记录 / 用户主页 / 公告弹层；通知卡片轻微进入、已读降低饱和度；`pages/messages/chat.vue` 支持实时刷新、发送成功细线勾选与低饱和红色网络异常提示；新增 `pages/my-ratings/index.vue` 我的评价页
- **实时提醒**：新增 `app/src/utils/realtime.js`（单例）：登录后建立 SSE `/api/notifications/stream?token=`，断线指数退避重连（最长 30s）+ 轮询降级 + 可见性恢复刷新；前台轻量 toast、后台系统通知；未读数以 `GET /api/notifications/unread-count` 服务端结果为准
- **通知与设置后端**：`notifications` 新增 `event_key / related_uuid / extra / read_at` 与事件唯一索引；新增 `notification_settings`、`announcements` 表；统一 `NotificationsService.create` 校验设置、事件去重并推送实时事件；新增 `GET /api/notifications/unread-count`、`GET/PATCH /api/notification-settings`、`GET /api/notifications/stream`、`GET /api/ratings/mine`、`GET /api/admin/notifications`、`GET/POST /api/admin/notifications/announcements`；评论 / 点赞 / 回复 / 关注 / 认领 / 评价审核 / 账号处罚 / 公告全部接入；系统通知不可关闭（传入 false 返回 400）
- **私信**：保留仅文本私信；发送成功向会话对方推送 `message` 实时事件；`sender_id` 始终由后端生成并忽略前端传入；禁言 / 封禁用户不能发送；管理员不能查看普通用户私信（移除 conversations / conversation_participants / messages 管理员 RLS 策略，私信举报正文固定脱敏）
- **管理后台**：新增「公告与通知」页 `/notifications`（发布公告、公告记录、通知发送记录筛选）与导航入口；私信举报页固定脱敏提示；保留评价 / 帖子 / 认领 / 举报 / 榜单 / 用户管理
- **迁移与验证**：新增 `server/sql/migrations/20261229_v0_9_0_notifications_realtime.sql`（执行前备份，可重复执行，不覆盖现有数据）；`server/scripts/acceptance-v0_9_0-messages.py` 37 项全部通过；`server/scripts/rls-v0_9_0-messages-test.py` 23 项全部通过；三端构建与红线扫描通过

### 修订版补充（关闭匿名展示、暂无评分语义、后台用户管理）

- **关闭匿名展示**：帖子 / 评论 / 评分 / 评价统一显示当前登录账号 `profiles.nickname`，未设置时显示「未设置昵称」；全部移除「匿名用户 / 匿名同学」文案与匿名发布选项；昵称由后端写入，前端传入 `author_name / author_id` 被忽略或白名单拒绝；未设置昵称时客户端与后端均引导先完善资料；昵称修改后新内容使用新昵称；游客可浏览公开内容但不能发帖、评论、评分、投票、关注或发送私信；不公开手机号 / 邮箱
- **暂无评分语义**：`GET /api/shops/:id/rating-summary` 无有效评分时 `averageScore / averageRating / user_rating` 返回 `null`、`ratingCount = 0`；店铺公开列表 / 详情 / 榜单的 `rating` 为 `null`、`ratingSummary.averageScore = null`，不再返回 `0` 或使用旧 `shops.rating` / 模拟评分；用户端与管理后台无评分显示「暂无评分」，不显示 `0.0`，评分人数为 0 时不显示星级分布与评价内容；清理 `sample-shops.json` 模拟评分；无有效评分店铺不进入高分榜
- **账号状态与权限**：新增 `user_admin_status` 表（`user_id / status / rating_allowed / muted_until / reason / updated_by / updated_at`）与 `profiles.last_login_at`；`admin_operation_logs` 重构为 `id / admin_id / action / target_type / target_id / reason / created_at`；`AccountStatusService` 在发帖 / 评论 / 评分 / 投票 / 私信 / 登录与 JWT 守卫统一校验禁言 / 封禁 / 评分权限；被封禁用户不能登录，被禁言 / 封禁用户不能写入；RLS 新增 `is_account_write_allowed / is_account_rating_allowed` 与 `profiles.role` 数据库触发器 `trg_profiles_role_guard`；删除 `messages_admin_all` 策略，管理员无法读取私信正文
- **后台用户管理**：新增 `server/src/admin-users/` 与接口 `GET /api/admin/users`、`/users/:id`、`/users/:id/posts|comments|ratings|reports|audit`、`PATCH /api/admin/users/:id/rating-permission|mute|unmute|ban|unban`，全部要求原因并写操作日志；列表显示 ID / 昵称 / 头像 / 注册时间 / 最近登录时间 / 状态与帖子 / 评论 / 评分 / 举报数量，支持昵称或用户 ID 搜索、注册时间与账号状态筛选；不返回邮箱 / 手机号 / 密码 / 登录凭证 / 私信内容；普通用户 403、未登录 401
- **管理后台**：新增用户管理 `/users`（列表、详情、内容 Tabs、禁止 / 恢复评分、禁言 / 解除、封禁 / 解除，全部必填原因）；评分页面无评分显示「暂无评分」；店铺编辑移除评分字段；私信举报处理显示脱敏提示；操作日志兼容用户管理动作
- **用户端**：移除匿名文案；店铺卡片 / 首页 / 榜单详情 / 店铺详情无评分显示「暂无评分」；店铺详情评分前检查昵称并引导完善资料；社区评论前检查昵称；移除商家管理页评分输入；存储归一化仅信任后端真实 `ratingSummary`
- **测试与验收**：`server/scripts/acceptance-v0_9_0.py` 重写为 89 项（**89/89 通过**）；`server/scripts/rls-v0_9_0-test.py` 扩充为 57 项（**57/57 通过**）；三端构建与 `/health`、`/api/shops`、`/api/rankings`、红线扫描全部通过

### 评分组件交互更新（1–5 整数评分）

- **整数评分规则**：后端 DTO 与 Service 仅接受 `score = 1 / 2 / 3 / 4 / 5`（`@IsInt` + 范围校验 + 自定义整数转换，小数 / 半星 / 布尔值返回 400），不再支持 0.5 半星；数据库结构与接口字段保持不变；平台测评同步改为 1–5 整数
- **用户端评分卡片**：改为 Double-Bezel 评分卡片；点击星星立即提交对应整数分（首评 `POST`、修改 `PATCH`）；点击星轻微放大并出现暖赭石柔和光晕、未选星变暗聚焦；数字以 `tabular-nums` 从 0 快速过渡到目标整数；重复点击目标星有轻推动效；提交成功卡片轻微上浮、底部出现低饱和橄榄绿完成线、右侧出现超细线性勾选图标；提交失败卡片左右轻晃并显示低饱和红色提示；不再显示 0.5 半星选项与半星文案
- **管理后台**：平台测评评分选项改为 1–5 整数；店铺评分列无评分显示「暂无评分」，不显示 `0.0`
- **验收截图**：`docs/screenshots/rating-interaction/rating-click.png`、`rating-success.png`、`rating-error.png`

### 用户评分与评价

- 新增 `shop_ratings` 表（`id / shop_id / user_id / score / review / status / hidden_reason / handled_by / handled_at / created_at / updated_at`；`UNIQUE (shop_id, user_id)`；`score` 1–5 且仅支持 0.5 半星；`review` ≤1000 字；`status` 为 `active / hidden / deleted`）
- 新增接口：`POST/PATCH/DELETE /api/shops/:id/ratings`（需登录）、`GET /api/shops/:id/ratings`、`GET /api/shops/:id/rating-summary`、`GET /api/shops/:id/admin-rating`（公开，游客可查看）
- 同一用户对同一店铺仅一条有效评分，重复提交返回 409；可修改 / 删除自己的评分与评价；普通用户不能修改或删除他人评分；评分被管理员处理后不可自行修改 / 删除
- 前端只提交 `score / review`；`rating / ranking / author_name` 等未声明字段由 DTO 白名单拒绝（400）；`score` 由后端校验 1–5 与 0.5 步进
- 平均分、评分人数、星级分布（`"1"` 至 `"5"` 每 0.5 档）与当前用户评分（`currentUserRating / myRating`）由后端实时按 `status = active` 计算；隐藏、删除或恢复后自动重算
- 用户端店铺详情页升级为「学生评分与评价」：半星选择、文字评价、提交 / 修改 / 删除、登录拦截与游客提示、分页评价列表；同时展示平台测评

### 管理员平台测评

- 新增 `admin_shop_ratings` 表（`id / shop_id / admin_id / score / comment / created_at / updated_at`；`UNIQUE (shop_id, admin_id)`；1–5 分 0.5 步进）
- 新增管理接口：`GET/POST/PATCH/DELETE /api/admin/shops/:id/admin-rating`、`GET /api/admin/shops/:id/rating-audit`；平台测评与用户评分分开存储，管理员不能修改普通用户评分分值
- 平台测评设置 / 修改 / 删除必须填写原因，写入 `shop_rating_audit`（`admin_rating_create / update / delete`）
- 店铺详情同时展示学生评分与平台测评；普通用户调用管理接口返回 403，未登录返回 401

### 恶意评分处理与审计

- 新增 `shop_rating_audit` 表（`id / shop_id / rating_id / operator_id / operator_role / action / old_score / new_score / reason / created_at`）与 `admin_operation_logs` 表
- 新增管理接口：`GET /api/admin/ratings`、`GET /api/admin/ratings/:id`、`GET /api/admin/ratings/:id/audit`、`PATCH /api/admin/ratings/:id/hide`、`DELETE /api/admin/ratings/:id`、`PATCH /api/admin/ratings/:id/restore`、`GET /api/admin/ratings/stats`、`GET /api/admin/operation-logs`
- 隐藏与删除必须填写原因；管理后台删除需二次确认；支持恢复误处理评分；处理结果发送站内通知（`type = rating_moderation`）
- 评分举报记录：`reports.target_type` 扩展支持 `rating`；登录用户可在店铺详情举报他人 `active` 评分（不能举报自己的评分，已隐藏 / 删除 / 非公开店铺评分不可举报）；管理后台举报管理支持按“评分”筛选并展示评分 / 评价 / 店铺 / 评分用户，评分审核列表显示待处理举报数，评分详情展示举报记录；管理员隐藏 / 删除评分后相关待处理举报自动标记已处理（`resolved`）
- `profiles.can_rate` 支持限制严重违规账号评分权限（`PATCH /api/admin/users/:id/rating-permission`），被限制用户评分写接口返回 403

### 自动榜单

- `rankings` 新增 `type`（`high_score / popular / recent_good / editor_pick / manual`）、`rule_config JSONB`、`calculation_note TEXT`；v0.9.0 起禁止新建手工榜
- 自动榜单由后端实时计算：高分榜按 `shop_ratings.status = active` 均分（可按 `minRatingCount` 过滤，可选 `includeAdminRating` 综合分并公开权重计算方式）；人气榜按收藏 + 浏览 `shops.view_count` + 评价数加权；好评榜按近 `timeRangeDays` 天有效评分均分；编辑推荐榜按 `admin_shop_ratings` 平台测评均分（与高分榜区分）
- 新增接口：公开 `GET /api/rankings/:id/items`；管理端 `GET /api/admin/rankings/:id/preview`、`POST /api/admin/rankings/:id/publish`、`POST /api/admin/rankings/:id/offline`、`PATCH /api/admin/rankings/:id`；自动榜单禁止手动增删条目或指定第一名（items 接口返回 400）
- 公开榜单只返回 `published` 店铺，店铺下架后实时移除；评分变化、隐藏 / 删除 / 恢复后实时重算；规则文档见 [`docs/ranking.md`](ranking.md)

### 帖子管理

- `posts.pin_expires_at` 支持置顶有效期，过期自动取消置顶；隐藏或删除帖子自动取消置顶且不能再置顶
- 新增接口：`PATCH /api/admin/posts/:id/hide`、`POST/DELETE /api/admin/posts/:id/pin`、`POST/DELETE /api/admin/posts/:id/feature`；保留 `PATCH pin / feature` 兼容接口；操作写入 `admin_operation_logs`
- 置顶帖子在社区首页优先展示并带置顶标识；公开帖子响应返回有效 `isPinned` 与 `pinExpiresAt`；普通用户不能置顶 / 加精

### 管理后台与用户端

- 管理后台新增：评分审核与评价管理 `/ratings`、平台测评 `/platform-ratings`、操作日志 `/operation-logs`；榜单管理增强类型 / 规则配置 / 自动预览 / 发布 / 下架；社区管理新增隐藏、置顶有效期与加精；数据概览新增评分与平台测评统计
- 管理后台保留：店铺审核、店铺管理、分类管理、社区统计、商家认领审核、管理员信息、退出登录、举报处理
- 用户端：店铺详情页评分与评价重写为半星评分 + 文字评价 + 平台测评展示；榜单详情展示后端 `rank / score` 与公开计算规则；版本更新为 v0.9.0（`versionCode 900`）

### 数据库、RLS 与数据安全

- 新增迁移 `server/sql/migrations/20261229_v0_9_0_ratings_rankings.sql`（单事务、可重复执行、仅新增不改旧数据）；同步 `server/sql/schema.sql`
- 需求中的 `shop_reviews` 与 v0.6 既有店铺审核记录表同名：保持既有表与数据不覆盖，v0.9 文字评价存于 `shop_ratings.review`
- RLS：`shop_ratings` 游客仅读公开 active、登录用户仅写自己的 active 评分（列级 UPDATE + 策略校验状态 / 处理字段）；`admin_shop_ratings` 公开可读、仅管理员可写；`shop_rating_audit / admin_operation_logs` 仅管理员；撤销 `profiles.can_rate` 的普通用户更新权限；帖子触发器禁止非管理员篡改置顶 / 加精 / 状态 / 过期时间
- 本地验证：旧库 + 既有数据先备份（生成 dump）→ 迁移连续执行两次成功 → 旧数据行数保持不变；全新库执行最新 `schema.sql` 成功；未触碰生产数据库

### 测试、构建与部署

- 新增 `server/scripts/acceptance-v0_9_0.py`：修订版共 89 项验收检查全部通过（覆盖关闭匿名 / 昵称 / 游客权限 / 暂无评分 / 半星评分与评价 / 平台测评 / 恶意评分审核与审计 / 自动榜单 / 帖子置顶与加精 / 后台用户管理 / 禁言封禁 / 敏感信息与私信脱敏 / 现有数据 / RLS / 红线扫描 / 三端构建 / `/health` / `/api/shops` / `/api/rankings`）
- 新增 `server/scripts/rls-v0_9_0-test.py`：修订版共 57 项 RLS 断言全部通过（含评分举报、账号状态 / 禁言 / 封禁 / 评分权限 / 角色保护 / 管理员操作日志新结构）；v0.8 RLS 回归 47 项通过
- 构建：server `npm run build`、admin `npm run build`、app `npm run build:h5`、app `npm run build:app` 全部通过；`/health` 版本 `0.9.0`
- 部署：当前环境未提供 Railway / Cloudflare / Supabase 生产凭据与部署 CLI，且生产数据库升级前必须先备份并执行迁移，本次未执行生产部署；交付与升级步骤见 [`docs/deploy-status-v0.9.0.md`](deploy-status-v0.9.0.md)

## v0.8.0 私信 / 关注 / 站内通知 / 商家认领 / 社区增强（2026-12-29）

> 版本说明：原计划 v0.8 功能已经实现；原计划 v0.9 功能并入 **v0.8.0**，不再将以下功能标记为 v0.9，当前目标版本统一为 `v0.8.0`（`versionName v0.8.0` / `versionCode 800`）。

### 社区增强

- 帖子新增 `images TEXT[]`（最多 9 张公开上传 URL）、`category`（`food / shop / help`）、`is_pinned`、`is_featured`；发帖 / 编辑页支持分类与图片上传预览、删除；社区列表与详情展示置顶 / 加精标签、分类、九宫格图片与预览
- 公开列表 `GET /api/posts` 支持 `category / sort(latest|hot|recommended) / feed(following)`：置顶优先；`feed=following` 需登录（未登录 401），仅返回已关注用户的帖子；社区首页新增分类 Tab 与「关注」内容流
- 管理后台社区管理新增帖子置顶（`PATCH /api/admin/posts/:id/pin`）与加精（`/feature`）操作；举报处理支持 `targetType=message` 私信举报
- 保留店铺收藏（`favorites`）与帖子投票（`votes / vote_options / vote_records`）；数据概览新增帖子 / 评论 / 用户 / 关注 / 待处理认领 / 已认证商家 / 会话 / 消息统计

### 私信

- 新增表 `conversations / conversation_participants / messages`（`(conversation_id, user_id)` 主键唯一 + 触发器限制每会话最多 2 名参与者；`messages.sender_id` 关联 `profiles` / `auth.users`；`content` 非空且 ≤ 2000 字符）
- 新增接口：`GET/POST /api/conversations`、`GET/POST /api/conversations/:id/messages`、`PATCH /api/messages/:id/read`
- 登录用户可向已存在普通用户或管理员发起会话并发送文本消息；游客 401；禁止向自己发送；`sender_id` 由后端按当前登录用户生成（忽略前端 `sender_id / senderId`）；只能查看自己参与的会话与消息；会话列表显示对方昵称、最后消息与时间、未读数；支持历史消息与标记已读；第一版不支持语音 / 视频 / 文件
- 违规私信通过 `POST /api/reports`（`targetType: 'message'`，仅会话参与者可举报）进入管理后台举报流程；管理员仅在举报处理中可见被举报私信内容，普通用户不可查看他人私信

### 关注

- 新增 `user_follows` 表：`follower_id / following_id` 关联 `profiles` 与 `auth.users`、`UNIQUE (follower_id, following_id)`、`CHECK (follower_id <> following_id)`、完整 RLS（公开可读、仅本人增删）
- 新增接口：`POST/DELETE /api/users/:id/follow`、`GET /api/users/:id/following|followers|posts`、`GET /api/users/:id`（公开个人主页：昵称 / 头像 / 关注数 / 粉丝数 / 帖子数 / `isFollowing`）
- 新增用户端页面：公开个人主页 `pages/user/profile`（关注 / 取关 / 私信 / 帖子列表）、关注与粉丝列表 `pages/user/follows`；新帖发布后向粉丝写入站内通知；第一版不做关注审核

### 站内通知

- 新增 `notifications` 表与 `GET /api/notifications`、`PATCH /api/notifications/:id/read`、`PATCH /api/notifications/read-all`；仅返回 / 操作本人通知
- 通知来源：新帖发布通知粉丝（`follow_post`）、商家认领审核结果（通过 / 驳回 / 解除）；用户端新增 `pages/notifications/index` 站内通知页及个人中心未读提示

### 商家认领

- 新增 `shop_claims` 表（`shop_id / applicant_id / contact / reason / status / review_note / reviewed_by / reviewed_at / created_at / updated_at`；状态 `pending / approved / rejected / revoked`；部分唯一索引保证每店仅一个 `approved`、同一用户同店不重复有效申请；`has_approved_shop_claim` SECURITY DEFINER 函数）
- 新增接口：`POST /api/shop-claims`、`GET /api/shop-claims/mine`、`PATCH /api/shops/:id`（已认证商家维护基础信息，不允许修改公开状态 / 分类）、管理端 `GET /api/admin/shop-claims`、`PATCH /api/admin/shop-claims/:id/approve|reject|revoke`
- 登录用户选择已有已上架店铺填写 `contact / reason` 提交，状态固定 `pending`；游客 401；`applicant_id` 由后端生成并忽略前端 `user_id / applicant_id`；重复认领 / 店铺已被认领返回 409；不得覆盖店铺原有数据
- 管理员通过后绑定申请人账号并通知，驳回必须填写原因并通知，解除认领通知申请人；已认领店铺公开显示 `isVerifiedMerchant`（「已认证商家」）；商家不能审核其他店铺、不能访问管理后台
- 新增用户端页面：`pages/shop-claims/index`（选择店铺提交申请与我的申请）、`pages/shop-claims/manage`（已认证商家维护基础信息）；店铺详情展示「已认证商家」标识与申请认领入口

### 管理后台

- 新增「私信举报」页 `/message-reports`（按 `targetType=message` 查看举报并处理 / 驳回 / 删除违规私信）、「商家认领」页 `/shop-claims`（待审核 / 已认证商家 / 已驳回 / 已解除 / 全部，通过 / 驳回 / 解除与详情抽屉）、「关注关系」页 `/follows`（只读列表 / 搜索）
- 社区管理新增帖子置顶 / 加精；数据概览新增「社区、关注与商家」统计区；保留店铺审核、店铺管理、榜单管理、帖子管理、评论管理、举报管理、分类管理、管理员信息与退出登录

### 数据库、RLS 与数据安全

- 新增迁移 `server/sql/migrations/20261229_v0_8_0_social_merchant.sql`（单事务、可重复执行、仅新增不改旧数据）；同步 `server/sql/schema.sql`；新增备份脚本 `server/scripts/backup-db.sh`（输出 `server/backups/` 已 gitignore）
- RLS：私信 / 会话 / 参与者仅参与者可读与发送（`sender_id = auth.uid()`）、消息仅可更新 `is_read`（不可改正文）；关注公开可读、仅本人增删；认领仅本人可读与提交 `pending`、管理员可审核；通知仅本人可读与标记已读；私信举报仅会话参与者可提交；`anon` 对私信 / 认领 / 通知无权限
- 本地迁移验证：旧版 schema + seed + 既有店铺 / 榜单 / 帖子 / 评论数据先备份再连续执行迁移两次成功，旧数据行数保持不变；全新库执行最新 `schema.sql` 成功；不触碰任何生产数据库

### 测试与构建

- 新增 `server/scripts/acceptance-v0_8_0.py`（39 项验收脚本 / 40 条检查，覆盖游客拦截、私信、关注、关注流、发帖通知、商家认领全流程、权限、现有数据、RLS、红线扫描、三端构建、`/health`、`/api/shops`）全部通过
- 新增 `server/scripts/rls-v0_8_0-test.py`（47 项 RLS 断言）全部通过；三端构建通过（server build、admin build、app build:h5、app build:app）
- 交付、部署与 APK 说明见 [`docs/deploy-status-v0.8.0.md`](deploy-status-v0.8.0.md)

## v0.7.0 更名校园食集 / 发帖昵称规范 / 管理员信息（2026-12-28，补全）

- **品牌更名**：项目更名为「校园食集（Campus Eats）」，用户端 manifest / H5 标题 / 导航品牌、管理后台标题 / 登录页 / 管理员信息、后端 Swagger 标题与全部当前文档统一更新；技术标识（仓库目录、包名、数据库名）不变
- **发帖昵称**：新增迁移 `server/sql/migrations/20261228_v0_7_0_author_nickname.sql`（可重复执行、迁移前备份），`posts / post_comments` 增加 `author_id` 与 `author_name`，回填既有数据、补充外键 / 一致性约束 / 索引与 RLS 防伪造策略；后端发帖 / 评论 / 编辑强制从当前登录账号与 `profiles.nickname` 生成作者信息，忽略前端 `author_name / authorName`，拒绝 `authorId / userId` 白名单外字段；无昵称返回 400 提示先完善资料；注册未填昵称默认邮箱前缀；个人中心补充缺失昵称提示
- **用户端发帖页**：只读展示「发布身份（来自账号资料）」当前账号昵称，不提供昵称输入框；无昵称时提示并跳转个人中心
- **管理后台**：新增「管理员信息」页 `/admin-info`（账号资料 / 角色 / 切换到用户端 / 修改密码 / 退出登录）；侧栏新增「管理员信息」与「用户端」切换入口；普通用户登录管理后台提示无权限、退出并跳转用户端；保留社区管理（帖子 / 评论 / 举报）、店铺审核、榜单、分类与备份
- **验证**：新增 `server/scripts/acceptance-v0_7_0.py` 35 项验收全部通过；RLS 测试扩展至 79 项通过；`community-test.py` 65 项、`smoke-test.py` 53 项回归通过；旧结构数据备份后迁移连续执行两次并回填验证通过；三端构建通过；Chromium 验证管理后台登录 / 管理员信息 / 退出与 H5 登录 / 发帖页只读昵称
- 生产迁移、部署与 v0.7.0 APK 云打包待按 `docs/deploy-status-v0.7.0.md` 执行（必须先备份）

## v0.7.0 社区 / 投票 / 登录优先与榜单调整（2026-12-28）

> 说明：本次需求标题写「升级到 v0.4.0」并要求当前版本 v0.4.0，但仓库基线已迭代至 v0.6.0（历史 `docs/deploy-status-v0.4.0.md` 与 `server/sql/migrations/20261228_v0_4_0_reviews_and_votes.sql` 已存在）。为不覆盖已有功能且避免版本号倒退，本次统一发布为 **v0.7.0**（`versionName v0.7.0` / `versionCode 700`）。

### 榜单与启动流程

- 首页移除「校园榜单 / 最新榜单」横向栏，仅保留店铺搜索、分类筛选、店铺列表、今天吃什么、上传店铺
- 「全部榜单」页新增「全部榜单 / 最新榜单」切换项，最新榜单并入其中作为一项展示；榜单详情仍只展示 `published` 店铺；保留原有榜单数据与管理后台榜单管理
- `pages.json` 首个页面改为登录页 `pages/login/index`（登录 / 注册 / 游客登录）；已登录直接进入首页，游客点击游客登录进入首页；退出登录返回登录页；保留管理员不开放注册

### 权限与登录回跳

- 必须登录：评论、收藏、投票、发帖、点赞、举报、上传店铺、查看我的收藏、查看我的帖子；游客可浏览店铺、全部榜单、社区帖子与评论
- 新增 `app/src/utils/auth-guard.js`：未登录点击受限功能记录当前页面与待续操作（收藏 / 点赞 / 评论 / 投票 / 举报 / 店铺评价 / 店铺投票等）并跳转登录；登录成功后返回原页面并在 `onShow` 继续执行；个人中心新增「我的帖子」入口
- 后端校验登录状态：`JwtAuthGuard` 对公开接口可选解析 Token（返回 `likedByMe / myOptionId`），其余接口强制 401；店铺评价提交与店铺人气投票自 v0.7.0 起也需登录；管理接口继续经 `RolesGuard` 校验 `admin / super_admin`，普通用户返回 403

### 社区与投票

- 新增表：`posts`、`post_comments`、`post_likes`、`votes`（帖子投票）、`vote_options`、`vote_records`、`reports`；旧店铺人气投票表 `votes` 重命名 `shop_votes` 并保留数据；迁移 SQL `server/sql/migrations/20261228_v0_7_0_community_posts_votes.sql` 可重复执行；同步 `schema.sql` 与完整 RLS
- 新增接口：`GET/POST /api/posts`、`GET/PATCH/DELETE /api/posts/:id`、`GET /api/posts/mine`、`POST/DELETE /api/posts/:id/like`、`GET/POST /api/posts/:id/comments`、`DELETE /api/comments/:id`、`GET/POST /api/votes`、`GET /api/votes/:id`、`POST /api/votes/:id/options/:optionId`、`POST /api/reports`，以及管理员 `/api/admin/posts|comments|reports` 审核接口
- 新增投票能力：创建投票（发帖时顺便创建或投票页创建）、查看投票列表 / 详情与结果、登录后投票、同一用户同一投票只能投一次（后端 + `uq_vote_record_user_vote` 唯一约束）；不实现多层评论、私信、关注与图片上传（可后续接入 Supabase Storage）
- 管理后台新增「社区管理」页：帖子管理、评论管理、举报管理（查看举报原因、删除违规帖子 / 评论、恢复帖子、标记已处理 / 驳回举报）
- 用户端新增页面：`community/index|detail|create|my-posts`、`votes/index|detail`、`cf-nav` 新增社区 / 投票入口；首页 / 榜单 / 个人中心联动更新；社区列表支持离线缓存回退

### 测试与版本

- 后端社区 e2e `server/scripts/community-test.py` 65 项通过；RLS 测试 `server/scripts/rls-test.py` 扩展至 76 项通过；v0.6 `smoke-test.py` 53 项回归通过；迁移脚本重复执行与旧票数据保留验证通过
- Chromium H5 实测：登录优先 / 游客登录 / 首页无最新榜单 / 社区浏览 / 游客投票跳转登录 / 登录回跳自动投票 / 评论 / 点赞 / 榜单切换通过
- 三端构建：`npm run build`（server / admin）、`npm run build:h5`、`npm run build:app` 通过；v0.7.0 未改变既有部署环境，上线前先执行迁移 SQL 再部署新后端（详见 `docs/deploy-status-v0.7.0.md`）

## v0.6.0 云端账号系统（Supabase Auth · 方案 A，2026-12-28）

### 账号与权限（方案 A：用户与管理员统一使用 Supabase Auth）

- 新增 Supabase Auth 邮箱 + 密码注册 / 登录 / 刷新 / 退出接口（`/api/auth/register|login|refresh|logout`），密码与会话由 Supabase Auth 管理，暂不支持手机号短信登录；登录页、注册页、个人中心、我的提交页上线，保留游客浏览模式
- 新增 `profiles` 表（`id → auth.users`、`nickname`、`avatar_url`、`role` 默认 `user`、`created_at`、`updated_at`）与 `auth.users` 注册触发器（角色固定 `user`）；管理员不开放注册，角色由数据库单独授权
- NestJS 校验 Supabase JWT：支持旧版 HS256（`SUPABASE_JWT_SECRET`）与新版 JWKS 非对称公钥（RS256 / ES256 / EdDSA，自动拉取并缓存 `auth/v1/.well-known/jwks.json`）；按 `profiles.role` 加载角色，`RolesGuard` 对全部 `/admin/**` 与管理上传接口要求 `admin / super_admin`，普通用户访问返回 403
- 管理后台登录改为 Supabase Auth 邮箱密码，登录后校验管理员角色（普通用户提示并退出）；修改密码改由 Supabase Auth 完成；退出登录撤销云端会话；请求拦截器支持 refresh token 自动续期

### 用户端功能

- 新增 `pages/login/index`、`pages/register/index`、`pages/profile/index`、`pages/my-submissions/index`；`cf-nav` 新增「我的」入口；设置页新增账号区块（登录状态 / 个人中心 / 退出登录）
- 上传店铺改为**必须登录**：未登录点击「上传店铺」弹窗提示登录并可跳转登录页；提交时不再要求 `deviceId`，后端按当前用户记录 `submitted_by` 与频率限制（同一用户 10 分钟最多 5 次）；新店铺固定 `pending / source=user`，提交后提示「等待审核」
- 我的提交按账号隔离，展示审核状态、驳回原因（`reviewNote`）与 `shop_reviews` 审核记录；未登录或切换账号不展示他人记录
- 云端收藏：新增 `app/src/api/favorites.js`、`app/src/utils/favorites.js`；登录后自动云端同步（云端为准，首次登录将本地收藏并入云端），保留本地缓存与离线读取，离线操作标记 dirty 待联网合并；详情 / 首页 / 收藏页统一使用 `toggleFavoriteSynced`

### 后端接口

- 新增：`POST /api/auth/register`、`POST /api/auth/login`、`POST /api/auth/refresh`、`POST /api/auth/logout`、`GET/PATCH /api/auth/profile`、`POST /api/auth/change-password`；`GET /api/favorites`、`PUT /api/favorites/sync`、`POST /api/favorites`、`DELETE /api/favorites/:shopId`
- 调整：`POST /api/shops` 与 `GET /api/shops/my-submissions` 改为需登录（无 `deviceId` 入参，按当前用户）；审核通过 / 驳回在同一事务写入 `shop_reviews`；管理端店铺响应增加 `submittedBy / submitter / reviewedByName / reviewHistory`；公开接口继续只返回 `published` 且分类 `active` 的店铺
- 移除旧 NestJS 管理员账号密码登录、`AdminBootstrapService`、`admins` 实体与 bcrypt/JWT 本地登录逻辑；`/api/auth/login` 改为 Supabase Auth 邮箱密码登录

### 数据库与 RLS

- 新增正式迁移 SQL `server/sql/migrations/20261228_v0_6_0_supabase_auth_accounts.sql`（单事务、可重复执行）：`profiles`、`shop_reviews`、`favorites`、`shops.submitted_by`、`shops.reviewed_by` 调整为 `profiles(id)` UUID 外键、索引与 Supabase RLS 策略
- RLS 最小权限：`anon` 仅可读 `published` 店铺 / 榜单 / 评价与 `active` 分类；`authenticated` 可提交自己的 `pending` 店铺（禁止 published / 冒名 / 伪造 source）、查看自己的提交与审核记录、管理自己的收藏、仅更新自己 `profiles.nickname / avatar_url`（`role` 无 UPDATE 列权限）；管理员经 `public.is_admin()` 可审核店铺、写审核记录、管理榜单与分类
- `server/sql/schema.sql`、`docs/database.md` 同步更新为 v0.6.0；旧 `admins` 表保留但不再用于登录

### 管理后台

- 店铺审核页新增「提交用户」列；详情面板展示提交用户昵称与脱敏 ID、审核人昵称与 `reviewHistory` 审核记录（状态 / 原因 / 审核人 / 时间）；继续支持榜单管理、评价投票、分类与数据备份
- 退出登录与修改密码改走云端会话；登录页文案与字段更新为邮箱 + 密码

### 文档、版本与测试

- 版本统一升级为 `0.6.0`（三端 `package.json`、`app/src/manifest.json` `versionName v0.6.0 / versionCode 600`、`constants.js` `APP_VERSION`、`/health` 与 Swagger）；`README.md`、`AGENTS.md`、`docs/api.md`、`docs/database.md`、`docs/testing.md`、`docs/api-testing.md`、`docs/project-structure.md`、`server/.env.example` 同步更新
- 新增 `server/scripts/mock-supabase-auth.mjs`（本地测试桩）、`server/scripts/rls-test.py`（本地临时库模拟 auth 角色验证 31 项 RLS 断言）；`npm run test:e2e` 重写为 v0.6.0 流程（53 项断言通过）
- 三端构建通过；用户端 `app/src` 与生产 H5 产物扫描无 `web-view`，无 `127.0.0.1` / `localhost` / `41485`（生产接口地址为 HTTPS）；完整记录见 `docs/deploy-status-v0.6.0.md`
- 生产环境已部署：Railway 后端 v0.6.0、Cloudflare Pages 管理后台与 H5 v0.6.0（生产接口 16 项验收通过），DCloud 云端证书 Android APK 产物 `release/campus-food-map-v0.6.0.apk`（SHA-256 `c3598706b07b8b4ae4dfee82d6407d34d207d160c9e545d7697e1e4d5f71bbcf`）

## v0.5.0 用户上传店铺与首页分类栏修复（2026-12-28）

### 用户端首页分类栏横向滑动断层修复

- `app/src/components/category-tabs/category-tabs.vue` 重构：`scroll-view scroll-x` + 内部 `inline-flex`（不设固定宽度、不再让整条分类列表共用大圆角底色）；每个分类项独立渲染，未选中项背景 `transparent`，选中项使用独立的胶囊背景（`--cf-clay-tint` + `--cf-clay` 文字）；统一 `margin-right: 16rpx` 间距；标签 `max-width: 160rpx` + `text-overflow: ellipsis`，长名称不再被直接裁切；左右各留 `24rpx`（移动端）/ 容器内边距（桌面端）安全边距，首尾文字不再被裁切
- 新增 `scroll-into-view` 自动定位：切换分类后当前选中项自动滚动到可视区域（`cf-cat-{index}`）
- 背景断层根因修复：uni-app `scroll-view` 内容容器为 flex 布局，内部容器需 `flex-shrink: 0` 才能撑出可滚动宽度（否则内容被压缩导致无法横向滚动）

### 用户端上传店铺（v0.3 需求补齐）

- 新增页面 `app/src/pages/submit-shop/index` 并在 `pages.json` 注册（首页仍以 `pages/index/index` 为首个页面）：表单含店铺名称、分类、位置、人均价格、营业时间、简介、图片（相册上传或图片链接），提交成功提示「提交成功，等待审核」，页面内「我的提交」展示审核状态与驳回原因
- 首页新增「上传店铺」入口（hero 操作区），提交成功后固定进入 `pending`，不进入公开列表
- 新增 `app/src/api/submit.js`（提交 / 我的提交 / 公开图片上传）与 `app/src/utils/storage.js` 的完整分类缓存（含 id）与提交记录缓存，接口失败时回退本地缓存或示例数据
- 首页榜单入口改为横向滑动卡片（`scroll-view scroll-x` + `inline-flex`），卡片含封面、标题与店铺数量，点击进入榜单详情页

### 后端（NestJS）

- 公开接口：`POST /api/shops`（用户端上传店铺，固定 `pending`、`source=user`、服务端日志记录、同一设备 10 分钟最多 5 次，超出 429）、`GET /api/shops/my-submissions?deviceId=`（我的提交记录，含审核状态与驳回原因）、`POST /api/upload/public`（公开图片上传，同一 IP 10 分钟最多 10 张）
- 管理接口：`GET /api/admin/shops` 新增 `source=admin|user` 筛选；`status=pending` 时用户端提交的店铺优先展示（`addSelect` 计算列 + 别名排序，规避 TypeORM 对含 `.` 的排序表达式解析报错）
- 公开接口继续只返回 `published` 且分类 `active` 的店铺；用户提交的 `pending` / `rejected` / `offline` 店铺在公开列表与详情均不可见（详情 404）；用户提交传入 `status` / `rating` / `source` 等多余字段直接 400，无法自行上架
- 驳回仍必须填写 `review_note`（空字符串 400），驳回原因通过「我的提交记录」返回给用户端；榜单仍只能添加 `published` 店铺
- 管理端店铺对象新增 `source` 与脱敏后的 `submitterDeviceId`（首 4 位 + `****` + 末 4 位）；公开接口不返回这两个字段
- `/health` 版本更新为 `"0.5.0"`，Swagger 版本 `0.5.0`

### 数据库与迁移

- `server/sql/schema.sql` 与 `shops` 表同步新增 `source VARCHAR(20) NOT NULL DEFAULT 'admin'`（`CHECK (source IN ('admin','user'))`）与 `submitter_device_id VARCHAR(64) NULL`，并新增索引 `idx_shops_source_status_created`、`idx_shops_submitter_created`、`idx_shops_pending_priority`
- 新增正式迁移 SQL `server/sql/migrations/20261228_v0_5_0_user_submit_shops.sql`：单事务可重复执行，既有店铺自动归为 `admin`，不修改任何既有数据
- `docs/database.md` 更新为 v0.5.0（新增字段、索引、v0.4→v0.5 迁移说明）；`docs/api.md` 更新为 v0.5.0（新增三个公开接口与来源筛选说明）

### 管理后台（Vue 3 + Element Plus）

- 店铺管理页新增「来源」列与来源筛选（用户提交 / 管理员），审核页同步新增来源列与「用户端提交的店铺优先展示」说明
- 店铺详情面板新增「提交来源」与「提交设备」（脱敏）字段

### 测试与构建（本地）

- 后端构建通过；本地 PostgreSQL 16 完成 v0.5.0 迁移并连续执行两次验证幂等
- 接口验收 29/29 通过（用户提交 10 + 公开隔离与审核 9 + 管理端来源 7 + 全局检查 3）
- 管理后台 UI 端到端 8/8 通过；H5 端到端 21/21 通过；控制台与页面错误 0
- 全局扫描：用户端源码无 `web-view` / `127.0.0.1` / `localhost` / `41485`

## v0.4.0 评价与投票模块（2026-12-28）

### 数据库与迁移

- `server/sql/schema.sql`：新增 `reviews`（店铺评价：`shop_id` FK CASCADE、`device_id`、`nickname`、`rating` 1–5、`content`、`status` `published/hidden`、`reply`、`replied_at`、时间戳）与 `votes`（人气投票：`shop_id` FK CASCADE、`device_id`、`vote_date DATE`、唯一约束 `uq_vote_shop_device_date (shop_id, device_id, vote_date)`）；索引 `idx_reviews_shop_status_created`、`idx_reviews_status_created`、`idx_reviews_device_shop`、`idx_votes_shop_date`、`idx_votes_date`；补齐 `trg_reviews_updated_at` 触发器；Supabase RLS 加固列表扩展到 8 张表
- 新增正式迁移 SQL `server/sql/migrations/20261228_v0_4_0_reviews_and_votes.sql`：单事务可重复执行，仅新增两表与索引 / 触发器 / RLS，不改动既有数据，不写入管理员账号；生产 `synchronize` 保持 `false`
- `docs/database.md` 更新为 v0.4.0 完整版（ER 图、两张新表结构、业务规则、全量建表 SQL、v0.3→v0.4 迁移说明、脱敏与安全规则）

### 后端（NestJS）

- 新增 `CommunityModule`（`Review` / `Vote` 实体、DTO、`CommunityService`、`CommunityController`、`AdminCommunityController`），并接入 `ShopsModule` 与 `DashboardModule`
- 公开接口（`@Public()`）：`GET /api/shops/:id/reviews`（分页，仅返回 `published` 评价，响应 `list / total / page / pageSize / totalPages / averageRating / reviewCount`）；`POST /api/shops/:id/reviews`（提交评价，返回 200 与公开评价对象）；`POST /api/shops/:id/vote` 与 `DELETE /api/shops/:id/vote?deviceId=`（投票 / 取消今日投票，返回 `shopId / voteCount / todayVoteCount / hasVotedToday`）；店铺非 `published` 或分类非 `active` 时统一 404「店铺不存在或已下架」
- 业务规则：`deviceId` 校验 `^[A-Za-z0-9_-]{8,64}$`；同一设备对同一店铺每个 Asia/Shanghai 自然日限 1 条评价、1 票（重复 400「今天已经评价过这家店铺了，明天再来吧」/「今天已经为这家店铺投过票了」，并发冲突由唯一约束 `23505` 兜底转 400）；取消投票仅删今日记录（未投 404），取消后可重投；回复 0–300 字（空字符串清除回复并置 `repliedAt=null`）
- 店铺公开列表 / 详情 / 管理端返回 `voteCount / todayVoteCount / reviewCount / reviewAvg`；详情传合法 `?deviceId=` 时额外返回 `hasVotedToday`；数据概览新增 `reviewTotal / hiddenReviews / voteTotal`
- 管理接口（JWT）：`GET /api/admin/reviews`（分页、`status / shopId / rating / keyword` 筛选、`deviceId` 脱敏「首 4 + `****` + 末 4」，长度 ≤8 显示 `****`）、`PATCH /api/admin/reviews/:id/status`（隐藏 / 恢复）、`PUT /api/admin/reviews/:id/reply`（回复 / 清空）、`DELETE /api/admin/reviews/:id`（删除）、`GET /api/admin/votes/stats`（全站汇总 + 按店铺排名，`totalVotes DESC, todayVotes DESC, shopId ASC`，`keyword` 只过滤列表）
- 公开接口不返回 `deviceId`、`status`；`/health` 版本更新为 `"0.4.0"`；Swagger 版本 `0.4.0` 并新增标签「评价与投票管理」；`server/package.json` 版本 `0.4.0`

### 管理后台（Vue 3 + Element Plus）

- 新增「评价与投票」页 `admin/src/views/Community.vue`（路由 `/community`，导航与 `chat` / `thumbUp` 图标）：「评价管理」Tab（关键词 / 状态 / 评分筛选、重置、总数统计、评价内容与回复预览、店铺、星级、用户（昵称 + 脱敏设备）、状态标签、提交时间、回复 / 隐藏 / 恢复 / 删除操作、分页）与「投票统计」Tab（累计票数 / 今日票数 / 有票店铺三张汇总卡、店铺关键词搜索、排名列表：排名 / 店铺 / 店铺状态 / 今日票数 / 累计票数）
- 回复弹窗（显示被回复评价摘录、300 字计数、保存后提示「回复已保存」/「回复已清除」）；隐藏 / 恢复提示；删除二次确认（标题「删除评价」、确认「评价已删除」）
- 数据概览新增「评价与投票」社区面板（评价总数与展示中数量、已隐藏评价、累计投票、快捷入口）
- 新增 `admin/src/api/community.js`；表格列宽在 1440 宽下无横向溢出；`admin/package.json` 版本 `0.4.0`

### UniApp 用户端（H5 + App）

- 新增 `utils/device.js`（本地匿名设备标识 `campus_food_device_id` 与昵称记忆 `campus_food_nickname`）、`utils/community.js`（评价离线缓存 `campus_food_reviews_<shopId>`、本机今日投票 `campus_food_my_votes`）、`api/community.js`（评价列表 / 提交、投票 / 取消）
- 店铺详情页 `pages/detail/detail.vue` 内嵌「人气投票」面板（今日票数 / 累计票数、投票 / 已投后取消、刷新保持）与「同学评价」区（平均分与总数、5 星选择 + 昵称 + 300 字内容与计数 + 提交、评价列表分页「加载更多评价」、店家回复展示、空态、失败态与「重新加载」、离线缓存提示与 toast）
- 详情请求携带 `deviceId` 获取 `hasVotedToday`；投票 / 评价成功后同步更新店铺缓存（`voteCount / todayVoteCount / reviewCount / reviewAvg`）；版本升级 `v0.4.0` / `versionCode 400`；`app/package.json` 版本 `0.4.0`

### 测试与构建（本地）

- `server`、`admin`、`app` 构建通过（`npm run build` / `npm run build:h5`）；本地 PostgreSQL 16 完成 v0.4.0 迁移 SQL 幂等验证（连续执行两次）
- 接口验收 29/29 通过（评价 16 项 + 投票 10 项 + 全局 3 项）；管理后台 UI 端到端 9/9 通过；H5 端到端 11/11 通过；控制台与页面错误 0
- 全局扫描：源码无 `web-view`；H5 产物无 `127.0.0.1` / `localhost` / `41485`

### 线上部署与测试

- Git 提交 `b187395` 推送 `main`；Supabase 执行 `server/sql/migrations/20261228_v0_4_0_reviews_and_votes.sql`（连续两次验证幂等），迁移后 `reviews / votes` 表、CHECK / UNIQUE / CASCADE 约束、5 个索引、`trg_reviews_updated_at` 触发器与 RLS 加固均已就位；8 家已上架店铺与 3 条示例榜单保持不变
- Railway 重新部署后端（部署 ID `dbc46bc3-d181-456e-80d4-372d3fe1b8a8`），`/health` 返回 `"version":"0.4.0"`；Cloudflare Pages 以线上接口地址重建并部署管理后台与 H5（H5 产物入口 `assets/index-xLQ36Bph.js`）
- 线上接口验收 29/29 通过；线上管理后台 UI 9/9 通过；线上 H5 UI 11/11 通过。首轮线上 H5 10/11，暴露刷新后评价加载中头部副标题误显示「还没有评价，来写第一条吧」的体验问题，已改为计算属性 `reviewsHeadSub`（加载中 / 失败 / 空态分别提示）并重建部署 H5，本地 H5 回归 11/11
- 线上测试数据全部清理（测试店铺、评价、投票、种子数据），保留 8 家已上架店铺与 3 条示例榜单
- 详细记录见 [`docs/deploy-status-v0.4.0.md`](deploy-status-v0.4.0.md)

### Android 云打包

- 先执行 `xvfb-run -a /opt/HBuilderX/cli open` 启动 HBuilderX，再以云端证书（`androidpacktype 3`）执行 `cli pack`；提交云端后约 3 分钟打包成功
- 产物：`release/campus-food-map-v0.4.0.apk`（36 MB，SHA-256 `136a475d0322b46a7daeede4f566c7f5227579ba6974af85c42779327716d375`）
- 包内核对：`manifest.json` 为 `v0.4.0 / 400`、`aapt2 dump badging` 为 `com.campus.foodmap versionCode 400 versionName v0.4.0`、内联线上 HTTPS 接口 2 次、含 `/reviews` `/vote` 调用与评价 / 投票全部文案、`usesCleartextTraffic=false`、`127.0.0.1 / localhost / 41485 / index.html` 命中 0、`web-view` 仅运行时组件文件；未进行真机安装验收（沙箱无 Android 设备）

## v0.3.0 店铺后台审核与榜单管理系统（2026-12-28）

### 数据库与迁移

- `server/sql/schema.sql`：`shops` 新增 `review_note`、`reviewed_at`、`reviewed_by`（外键 `fk_shops_reviewed_by`）；`rankings` 新结构 `title / cover_image / description / status(draft,published,offline) / sort / created_at / updated_at`；`ranking_items` 新增 `updated_at`、唯一约束 `uq_ranking_shop (ranking_id, shop_id)` 与查询索引；补齐 `set_updated_at` 触发器
- 新增正式迁移 SQL `server/sql/migrations/20261228_v0_3_0_shop_review_and_rankings.sql`：增量迁移、历史 `published` 店铺保持上架、旧榜单字段数据迁移并清理、不含管理员密码；生产关闭 `synchronize`
- `docs/database.md` 更新为 v0.3.0 完整版（ER 图、审核状态流转、榜单结构、全量建表 SQL、v0.2→v0.3 迁移说明与安全规则）

### 后端（NestJS）

- 店铺审核状态机：新增固定 `pending`（请求体传 `status` 400）；新增 `PATCH /api/admin/shops/:id/approve|reject|offline|resubmit`；驳回 `reviewNote` 必填（1–500）；编辑 `published` / `rejected` 自动回到 `pending` 并清空审核信息；`offline` 幂等；`/status` 兼容映射；管理端列表与详情返回 `reviewNote / reviewedAt / reviewedBy / reviewedByName`
- 榜单模块：公开 `GET /api/rankings`（仅 `published`，分页，`sortBy=sort|latest`）与 `GET /api/rankings/:id`（仅 `published`，只含已上架且分类启用店铺，按 `ranking_items.sort` 升序，否则 404）
- 榜单管理接口（全部 JWT）：`GET/POST /api/admin/rankings`、`GET/PUT/DELETE /api/admin/rankings/:id`、`PATCH /api/admin/rankings/:id/status`、`POST /api/admin/rankings/:id/items`、`PUT/DELETE /api/admin/rankings/:id/items/:itemId`、`PATCH /api/admin/rankings/:id/items/sort`（支持 `items` / `itemIds` / `orderedIds`）
- 业务校验：新建榜单默认 `draft`、直接传 `published` 400；添加店铺检查存在（404）、仅 `published`（400）、重复（400）；发布校验标题非空、至少一个店铺、全部 `published`（400 并列出店铺名）；删除榜单事务内删条目；删除店铺同步清理 `ranking_items`
- 数据概览新增 `rejected`、`rankingTotal`、`publishedRankings`；`/health` 版本更新为 `"0.3.0"`；Swagger 版本 `0.3.0`
- 统一响应 `{ code, message, data }` 与错误码 `400/401/403/404/409/500`，不返回管理员密码哈希、JWT 密钥与内部堆栈

### 管理后台（Vue 3 + Element Plus）

- 新增「店铺审核」页：概览待审核 / 已驳回数量与快捷入口、待审核 / 已驳回 Tab 计数、按状态筛选、查看完整信息抽屉、审核通过确认弹窗（展示完整信息）、驳回原因输入框必填、已驳回显示原因、下架、重新提交、删除 / 下架二次确认
- 店铺编辑：已上架提示「修改后需重新审核」、已驳回提示「修改后将重新提交审核」，保存前二次确认；编辑保存后回到待审核
- 新增「榜单管理」页与榜单详情页：列表（店铺数量、封面缩略图 / 占位、状态筛选、标题搜索、分页）、新建 / 编辑（封面上传）、发布前检查（标题 / 店铺数量 / 店铺状态逐项展示，不通过时禁用确认发布）、发布 / 下线、删除二次确认、添加店铺下拉仅列出 `published` 店铺、移除店铺、修改推荐理由、上移下移 / 拖拽排序
- 表格列宽压缩，修复 1440 宽度下店铺审核 / 店铺管理页横向溢出；榜单列表默认每页 20 条并在新建后回到第一页

### UniApp 用户端（H5 + App）

- 新增榜单列表 `pages/rankings/index`（下拉刷新、上拉加载、分页 10 条、失败读缓存、无缓存空态、H5 滚动兜底监听）与榜单详情 `pages/rankings/detail`（封面 / 占位、简介、入选数量、店铺条目名称 / 分类 / 位置 / 价格 / 评分 / 推荐理由、点击进入店铺详情、离线读取缓存并标记「离线缓存」、无缓存空态「重新加载」）
- 首页新增「校园榜单」模块：热门榜单 3 张卡片、最新榜单 3 条、全部榜单入口；无榜单时显示「榜单即将上线」空态；同步逻辑与店铺同步节流（60 秒）协同
- 新增 `api/ranking.js`、`utils/rankings.js`（缓存键 `campus_food_rankings`、`campus_food_rankings_meta`、`campus_food_ranking_detail_<id>`），详情页只保留 `published` 店铺条目并按 `sort` 排序
- 版本升级：`app/package.json`、`manifest.json`（`versionName: v0.3.0`、`versionCode: 300`）；`admin/package.json` 同步 `0.3.0`
- 测试中发现并修复的真实缺陷：榜单详情页首次进入因 `loading` 守卫导致一直停在「正在加载榜单…」；H5 实际滚动容器为 `document.body` 导致 `onReachBottom` 不触发上拉加载；榜单详情断网时来源误显示「线上数据」而非「离线缓存」

### 测试与构建（本地）

- `server`、`admin`、`app` 均构建通过（`npm run build` / `npm run build:h5` / `npm run build:app`）
- 接口验收 36/36 通过（店铺审核 14 项 + 榜单 20 项 + 全局检查 2 项）
- 管理后台 UI 端到端 18/18 通过；H5 端到端 14/14 通过；控制台与页面错误 0
- 全局扫描：源码无 `web-view`；`admin/dist`、H5 与 App 构建产物无 `127.0.0.1` / `41485`，`localhost` 仅框架/Axios 内部，`web-view` 仅 UniApp 运行时组件清单，`index.html` 仅 `_redirects` 回退配置

### 文档

- `docs/api.md` 更新为 v0.3.0（公开榜单接口、审核与榜单管理接口、校验规则、错误码、Swagger 标签、用户端榜单缓存策略）
- `docs/deploy-free.md` 增加「十一、v0.3.0 升级部署」章节（迁移 SQL、Railway / Cloudflare Pages 重部署、线上测试表、云端证书云打包）
- `docs/deploy-status-v0.3.0.md` 新增：线上部署、测试与 APK 云打包记录
- `README.md` 更新为 v0.3.0 范围、页面与接口说明

### 线上部署与测试（2026-12-28）

- GitHub 提交 `f0b77df` 并推送 `main`
- Supabase 生产库执行 `20261228_v0_3_0_shop_review_and_rankings.sql`（重复执行幂等）：`shops` 审核字段与 `rejected` 状态、`rankings` 新结构、`ranking_items.updated_at` 与 `uq_ranking_shop` 全部生效；历史 8 家 `published` 店铺保持上架
- Railway 重新部署后端（部署 ID `38b60dcf-bacd-46eb-83c8-bd956cb02fad`），`/health` 返回 `version: "0.3.0"`
- Cloudflare Pages 重新部署：管理后台以内联 Railway 地址重新构建；H5 重新 `build:h5`；两个站点产物均含 `_redirects`
- **线上接口验收 36/36 通过**（店铺审核 14 + 榜单 20 + 全局 2）
- **线上管理后台 UI 18/18 通过**、**线上 H5 UI 14/14 通过**，控制台错误 0、页面异常 0、失败接口请求 0
- 线上数据：8 家已上架店铺；保留 3 条已发布示例榜单（本周校园人气榜 / 夜宵解馋榜 / 轻食健康榜，共 7 条店铺条目）；测试店铺与测试榜单已清理

### Android APK 云打包（2026-12-28）

- DCloud 账号手机号验证完成后，使用 HBuilderX 5.39 CLI + **云端证书**（`--android.androidpacktype 3`）提交云打包成功（`Android Cloud Certificate`，05:14:54 提交 / 05:17:47 完成）
- 产物：`release/campus-food-map-v0.3.0.apk`（36 MB，SHA-256 `a419e55f5749a6d8fa639f59846cb65d9e2db24e8101694fa0f8007e4f329065`）
- 包内核对：`versionName v0.3.0` / `versionCode 300` / AppID `__UNI__EE3DA10`；`app-service.js` 内联 Railway HTTPS 接口；应用资源无 `127.0.0.1` / `localhost` / `41485` / `web-view` / `index.html`；云端证书签名 `META-INF/CERT.RSA`
- 说明：沙箱无 Android 真机 / 模拟器，真机安装验收待用户在手机上完成

## v0.2.0-test 部署准备与云端执行记录（2026-12-28）

### 新增部署产物

- `server/sql/schema.sql`：正式建表 SQL（6 张表、约束、索引、触发器，可重复执行，不含管理员密码）
- `server/sql/seed-demo.sql`：8 个测试分类 + 10 家示例店铺（8 published / 1 pending / 1 offline）+ 21 条菜品，可重复执行
- `render.yaml`：Render Blueprint（`server/` 根目录、`/health` 健康检查、免费计划与全部环境变量占位）
- `docs/deploy-status-v0.2.0-test.md`：本地验证结果、云平台阻塞原因与补齐凭据后的执行步骤
- `app/.env.production`：注释改为中文描述，移除注释中的回环地址字样；接口仍为 HTTPS 占位，待替换为真实 Render 域名

### 本地复验（全部通过）

- 全新 PostgreSQL 16 执行 `schema.sql` + `seed-demo.sql` 并重复执行：6 表、18 约束、11 索引、8 分类 / 10 店铺（8/1/1）/ 21 菜品 / 0 管理员，幂等
- 生产模式（`DATABASE_URL` + `NODE_ENV=production` + 关闭 Swagger）连接该库：首次启动自动创建 `super_admin`（bcrypt `$2b$10$`，长度 60）；`/health`、`/api/shops`（8 家已上架）、登录、数据概览、CORS 白名单、HTTPS 上传地址全部通过
- 后端 82 项断言通过；接口与安全验收 30/30 通过
- 管理后台构建通过，浏览器端到端 22/22 通过（含上传、新增、上下架、编辑、删除二次确认、刷新保持登录、退出）
- 用户端 H5 端到端 15/15 通过（列表、分类、搜索、详情、收藏、断网缓存、无缓存示例、无 `<web-view>`、无本地调试地址）
- 关键字扫描：`app/src` 全 0；App/H5 构建产物无 `127.0.0.1`/`localhost`/`41485`，`web-view` 仅 UniApp 运行时定义；`admin/dist` 的 `localhost` 仅来自 Axios 内部
- App 配置：版本 `0.2.0` / `v0.2.0-test`、`versionCode 200`、首页 `pages/index/index`、仅 `INTERNET` 权限、`usesCleartextTraffic=false`

### 云端阻塞（未执行）

- 环境无 GitHub / Supabase / Render / Cloudflare / DCloud 凭据：`gh` 未登录、Supabase API 401、Render API 401、Cloudflare API 403
- 未创建线上资源、未生成线上地址、未执行 APK 云打包（按「线上测试未通过不打包」停止）；所需凭据与后续命令见 `docs/deploy-status-v0.2.0-test.md`

## v0.2.0-test 第一阶段验收（2026-12-28）

### 验收中发现并修复

- `server/src/database/data-source.ts`：移除 `DB_PASSWORD` 的 `'postgres'` 硬编码回退，未设置 `DB_PASSWORD`（且未配置 `DATABASE_URL`）时启动即报错；`server/.env.example` 与 `docs/deploy.md` 同步说明该变量为必填
- `server/src/auth/dto/login.dto.ts`：用户名 / 密码缺失或超长的校验提示改为中文（原 `MaxLength` 为英文提示）
- 验收脚本自身时序与定位问题（非应用缺陷，未改动业务逻辑）：数据概览首次渲染值为 0 需等待数据返回；ElMessage 旧消息文本复用导致上架等待提前通过；断网拦截范围过宽误伤 Vite 模块；H5 60 秒自动同步间隔导致断网场景需点击「刷新数据」触发；uni-app 本地存储为 `{ type, data }` 包装格式；失效 Token 场景需新开页面触发完整加载

### 验收结果（全部通过）

- 后端 82 项接口回归通过；另做 55 项验收接口与安全实测通过（未登录访问 9 个管理 / 认证 / 上传接口均 401、普通 admin 删除分类 403、SQL 注入与排序注入被参数化或枚举校验拦截、公开接口仅 published、所有响应无 password_hash、缺失 DB_PASSWORD 与弱 JWT_SECRET 均拒绝启动）
- 管理后台端到端 32/32：登录、数据概览、店铺新增（含上传与选择已上架）、公开接口可查、下架后公开不可见、重新上架、编辑、删除二次确认（取消保留 / 确认删除）、分类 CRUD、修改密码并改回、刷新与直接打开 `#/shops`、退出登录、未登录与失效 Token 自动跳登录
- UniApp H5 端到端 25/25：8 家线上店铺、分类筛选、搜索、详情 `GET /api/shops/:id`、收藏与收藏页、本地缓存 8 家、断网后点击刷新显示「离线缓存 · 最后同步」、清缓存后回退 10 家内置示例且不白屏、设置页显示 `v0.2.0-test` 与接口地址
- 生产模式（`NODE_ENV=production`）：`/health` 200、`/api/shops` 200、`/api/docs` 与 `/docs` 404、CORS 仅放行 `CORS_ORIGIN` 白名单、未登录管理接口 401、管理员登录 200
- 构建：`server`、`admin`（含 `_redirects`）、`app` 的 `build:h5` / `build:app` 全部成功；H5 生产包在接口失败时回退 10 家内置示例、不白屏
- 关键地址扫描：`app/src` 的 `web-view` / `127.0.0.1` / `localhost` / `41485` / `index.html` 命中数均为 0；App / H5 产物中 `127.0.0.1` / `localhost` / `41485` 为 0（`web-view` 仅为 UniApp 运行时组件定义，`index.html` 为 `_redirects` 的 SPA 回退配置）

## v0.2.0-test 后端安全加固、Swagger、上传配置与后台页面补齐（2026-12-28）

### 安全修复

- 移除写死的开发 JWT 密钥：新增 `server/src/common/config/jwt-secret.ts`（`resolveJwtSecret`），生产环境缺失 `JWT_SECRET` 直接启动失败，开发环境缺失时生成进程级随机密钥并告警
- `seed.ts` 不再写死默认管理员密码：必须通过 `ADMIN_PASSWORD` 提供 8–64 位且含字母和数字的密码，否则报错退出；`server/.env.example` 的 `ADMIN_PASSWORD` 留空
- `.env.example` 仅保留占位值，仓库内不包含真实 `.env`、真实密钥或数据库地址；生产环境仍强制校验 `JWT_SECRET` 长度与示例值

### 后端

- 健康检查：根路径 `GET /health` 改为直接返回 `{ status: 'ok', service, version, time }`；`GET /api/health` 保持统一响应 `{ code, message, data }`
- 统一错误处理：JWT 过期 / 无效分别返回明确的 401 文案；未知路由 404 转为「接口不存在」；403 转为「当前账号无权执行该操作」；上传超限与字段错误转为中文提示且不泄露堆栈
- 上传接口：`MAX_FILE_SIZE` 接入 Multer（默认 5MB，可下调、不可超过 5MB），响应 `maxSize` 为实际生效值；文件名为 `YYYYMM/<uuid>.<ext>`，三重校验 MIME / 扩展名 / 魔数；生产要求 HTTPS 的公网访问地址
- Swagger：由 `SWAGGER_ENABLED` 控制（未设置时非生产开启、生产关闭），仅挂载 `/api/docs`，`/docs` 302 跳转；登录、分类、店铺、上传、数据概览均补充接口说明与 JWT Authorize
- 数据概览：`GET /api/admin/dashboard` 的 `recentShops` 按 `createdAt DESC, id DESC` 取 5 条，返回 `createdAt` 与 `categoryName`
- 冒烟测试扩展到 82 项：新增根 `/health` 原始结构、未知接口 404、dashboard 最近新增字段、UUID 文件名与 `maxSize`、Swagger 端点与重定向断言；`ADMIN_PASSWORD` 改为必须由环境变量提供

### 管理后台

- 新增独立「修改密码」页 `admin/src/views/Password.vue`（路由 `/password`、侧边导航），修改成功后自动退出并跳转登录
- 原「数据与安全」页更名为「数据与备份」，移除内嵌改密表单
- 数据概览「最近新增的店铺」改用 `createdAt` 展示；新建店铺成功提示按实际状态显示（避免选「已上架」仍提示待审核）
- 登录页提示首次登录后前往「修改密码」页更新初始密码

### 用户端

- `app/src/api/request.js` 的私有网段判断移除 `localhost` / `127.0.0.1` 字面量，`app/src` 中 `web-view`、`127.0.0.1`、`localhost`、`41485`、`index.html` 命中数为 0
- H5 实测通过局域网 IP 访问接口，保留收藏、断网缓存与无缓存 10 家内置示例回退；生产 H5 构建产物在接口不可达时同样回退内置示例，不白屏

### 文档与验证

- 同步 `README.md` 与 `docs/` 下的 `api.md`、`api-testing.md`、`database.md`、`deploy.md`、`deploy-free.md`、`PRD.md`、`project-structure.md`、`testing.md`、`cloud-build-v0.2.0-test.md`
- 验证结果：后端 `npm run build` 通过，`npm run test:e2e` 82 项断言全部通过；普通 `admin` 删除分类 403 实测通过；生产模式实例 `/health`、Swagger 关闭、CORS 白名单、上传 `maxSize=1048576` 与超限 413 复测通过；管理后台构建通过并完成 25 个功能点 E2E；用户端 H5 22/22 通过；`build:app`、`build:h5` 通过

## v0.2.0-test 后端完善与接口验证（2026-12-28）

- 统一健康检查响应：根路径 `GET /health` 与 `GET /api/health` 均返回 `{ code, message, data }`，`data` 为 `{ status, service, version, time }`
- 上传接口错误提示：超过 5MB 返回 `413` 且提示「图片大小不能超过 5MB」；表单字段名不是 `file` 返回 `400` 且提示「上传字段名应为 file 且仅支持单张图片」
- 上传生产环境地址保护：`NODE_ENV=production` 时必须配置 `PUBLIC_BASE_URL` 或 `RENDER_EXTERNAL_URL`，且禁止使用 `localhost` / `127.0.0.1`，避免线上返回调试地址
- `seed` 脚本不再在控制台打印明文管理员密码
- 新增 [`docs/api-testing.md`](api-testing.md)：按顺序给出健康检查、公开接口、401 校验、登录、分类 CRUD、上传、店铺 CRUD 与上下架、修改密码、Swagger 的 curl 示例
- 冒烟测试扩展到 76 项：新增根路径 `/health` 统一结构、JPG/WEBP 上传、字段名错误、5MB 中文提示断言
- 验证：`npm run build`、`npm run start:dev` 正常；76 项断言全部通过（真实 PostgreSQL 16）

## v0.2.0-test Android 云打包适配（2026-12-28）

- `app/src/manifest.json`：`versionName` 统一为 `v0.2.0-test`、`versionCode 200`；Android 权限仅保留 `INTERNET`；`usesCleartextTraffic` 改为 `false`；图标改为 5 个密度独立文件，新增 hdpi/xhdpi/xxhdpi 自定义启动图
- `app/src/static/`：新增 `icon-mdpi/hdpi/xhdpi/xxhdpi/xxxhdpi.png`、`splash-hdpi/xhdpi/xxhdpi.png`
- `app/src/api/request.js`、`app/vite.config.js`：开发期局域网 HTTP 判断改为编译期常量 `__ALLOW_HTTP_DEV_API__`，生产构建剔除；App 产物 `web-view` / `127.0.0.1` / `localhost` / `41485` 命中数为 0
- 修复店铺卡片 `@tap` 被原生事件覆盖导致点击进详情时 `id=[object Object]` 的问题：事件改名 `select`，首页与收藏页改用 `@select="goDetail"`
- 版本统一：`app/package.json`、`utils/constants.js`（`APP_VERSION`）与设置页显示 `v0.2.0-test`
- 验证：后端 `/health`、`/api/shops` 正常；无头浏览器 20 项端到端断言通过（列表 / 分类 / 搜索 / 详情 / 收藏 / 断网缓存 / 无缓存示例）；`npm run build:app`、`npm run build:h5` 通过
- 云打包：HBuilderX 5.39 CLI 实测返回 `user not login`，未产出 APK；需登录 DCloud 账号、重新获取真实 AppID 并替换 `.env.production` 的线上 HTTPS 域名后执行，详见 `docs/cloud-build-v0.2.0-test.md`

## v0.2.1-test 部署适配（2026-12-28，免费云部署）

适配 GitHub + Supabase PostgreSQL + Render + Cloudflare Pages 免费部署方案，详见 `docs/deploy-free.md`。

### 后端

- `data-source.ts`：支持 `DATABASE_URL`（优先于 `DB_HOST` 等），远程数据库默认启用 SSL，连接池上限默认 5（`DB_POOL_MAX` 可调）
- `main.ts`：新增根路径 `GET /health`（Render 健康检查 / 探活）；Swagger 同时挂载 `/docs` 与 `/api/docs`；生产环境严格 CORS 白名单（`CORS_ORIGIN` 优先、兼容旧 `CORS_ORIGINS`，忽略 `*`，不放行 `localhost`/`127.0.0.1`）；生产环境强制校验 `JWT_SECRET`（≥32 位且非示例值）；开启 `trust proxy`
- 新增 `AdminBootstrapService`：首次启动检查 `admins` 表，为空时使用 `ADMIN_USERNAME` / `ADMIN_PASSWORD` 创建 `super_admin`，bcrypt 哈希入库；不写入公开 SQL
- `upload.controller.ts`：`PUBLIC_BASE_URL` 未配置时回退 Render 的 `RENDER_EXTERNAL_URL`
- 示例数据复制到 `server/data/sample-shops.json`，`seed` 自动查找，兼容仅部署 `server/` 目录
- `server/.env.example` 补充 `DATABASE_URL`、`DB_SSL`、`CORS_ORIGIN` 及 Render 生产示例；`package.json` 增加 `engines.node >= 20`

### 管理后台

- 新增 `admin/public/_redirects`（`/* /index.html 200`），构建自动复制到 `dist/_redirects`
- 店铺表单封面支持直接填写外链图片 URL（HTTPS 推荐），并保留下载 / 上传；校验地址以 `https://`、`http://` 或 `/uploads/` 开头
- `.env.example` 补充 Cloudflare Pages 环境变量说明

### 用户端

- 新增 `app/public/_redirects`，`vite.config.js` 构建钩子复制到 H5 产物根目录
- `vite.config.js` 生产构建校验：`VITE_API_BASE_URL` 必须为 HTTPS，禁止 `localhost` / `127.0.0.1`，防止调试地址进入正式包
- `api/request.js`：正式构建（`PROD`）忽略并拒绝非 HTTPS 接口地址，设置页不允许保存 `http://`；缺协议时公网地址默认补 `https://`、局域网地址补 `http://`
- `.env.development` 改为 `.env.development.example` 模板（本地 `.env.development` 不再入库）；`.env.production` 使用 Render HTTPS 占位地址；`.env.example` 说明开发 / 生产填写方式
- 更新 `.gitignore`：忽略所有 `dist/`、`.env`、`.env.local`、`.env.*.local`、`app/.env.development`、`uploads/` 等

### 文档与验证

- 新增 `docs/deploy-free.md`：平台部署步骤、环境变量示例、健康检查与 CORS 说明、`_redirects`、部署检查清单、免费方案限制与故障排查
- 同步 `README.md`、`docs/database.md`（建表 SQL 可重复执行、管理员安全创建说明）、`docs/api.md`、`docs/deploy.md`、`docs/project-structure.md`、`docs/testing.md`
- 验证：后端 `npm run build`、72 项接口断言通过；根 `/health`、`/api/health`、`/docs`、`/api/docs` 返回 200；生产模式 CORS 白名单与首次启动创建管理员（`$2b$10$` 哈希）通过；`DATABASE_URL` 迁移与 seed 通过；管理后台 / H5 产物均包含 `_redirects`；H5 生产构建拒绝 HTTP 及本地地址

## v0.2.1-test（2026-12-28）

修复 Android 测试包打开显示 `http://127.0.0.1:<随机端口>/index.html` 与 `net::ERR_HTTP_RESPONSE_CODE_FAILURE` 的问题。

### 根因

- v0.1 / v0.2 初版为在无 HBuilderX 环境下直出 APK，使用了自建 Android WebView 壳（`app/android/`）：`MainActivity` 通过 `AssetsHttpServer` 在 `127.0.0.1` 随机端口加载内嵌 H5 的 `index.html`。这不是 UniApp 原生运行方式，本地服务失败时 WebView 报 `ERR_HTTP_RESPONSE_CODE_FAILURE`（用户看到的端口 41485 即该随机端口）。
- 排查确认 `app/src` 中无 `<web-view>`，`pages.json` 首页为 `pages/index/index`，页面数据已通过 `uni.request` 请求 NestJS API；问题仅来自 WebView 壳。

### 修复

- 删除 `app/android/` 壳工程、`dist/` 下 2 个旧壳 APK 及文档中的相关引用；`app/` 恢复为纯 UniApp 原生工程
- 接口地址改为环境变量配置：移除 `http://localhost:3000/api` 硬编码默认值；新增 `app/.env.development`（开发：电脑局域网 IP）、`app/.env.production`（正式：HTTPS 域名）、`app/.env.example`（复制为 `.env.local` 覆盖）；未配置时请求直接失败并回退缓存 / 示例数据
- 内置示例数据迁移至 `app/src/data/sample-shops.json`，不再跨出 `app/` 引用仓库根目录 `data/`
- 设置页适配「未配置接口地址」的显示与提示；版本号升至 `v0.2.1-test`
- `manifest.json`：`versionName 0.2.1-test` / `versionCode 3`；`usesCleartextTraffic: true`（测试包允许局域网 HTTP，正式发布建议 `false`）；`minSdkVersion 23` / `targetSdkVersion 34`；H5 devServer 端口 `5174`
- `package.json` 脚本改为 `dev:h5` / `build:h5` / `dev:app` / `build:app`（`uni -p app`）
- 后端非生产环境 CORS 放行局域网私有网段来源（`10.x` / `172.16-31.x` / `192.168.x` 任意端口），便于手机浏览器与 H5 调试
- `vite.config.js` 增加 `server.host: 0.0.0.0`、`port: 5174`
- 重写 `docs/deploy.md`（环境变量、H5 运行与部署、HBuilderX 真机调试、Android 云打包步骤），同步 `README.md`、`docs/testing.md`、`docs/project-structure.md`、`docs/api.md`、`docs/PRD.md`

### 验证

- `npm run build:h5` 通过；默认产物内联 `.env.production` 的 HTTPS 地址，源码与产物均无 `localhost` / `127.0.0.1` 硬编码
- `npm run build:app` 通过，生成 `app/dist/build/app/`
- 后端 `npm run test:e2e`：72 项断言通过；局域网 Origin 请求返回对应 CORS 允许头
- H5 联调（无头 Chromium）：线上同步 8 家、详情正常、离线回退缓存并显示「离线缓存 · 最后同步 …」、无缓存回退 10 家内置示例，无控制台错误

### 说明

- 仓库不再自带 APK；Android 测试包请按 `docs/deploy.md` 使用 HBuilderX 真机运行或云打包（DCloud 公共测试证书）。安装前请先卸载旧壳测试包（签名 / 包名可能不同）
- 首次真机运行 / 云打包前需在 `src/manifest.json` 重新获取 AppID（`__UNI__000000` 为占位值）

## v0.2.0-test（2026-12-28）

管理后台与后端上线；用户端改为 REST API + 本地缓存，保留收藏、随机推荐与 JSON 导入导出。

### 后端（`server/`，NestJS 11 + TypeORM 0.3 + PostgreSQL 16）

- 6 张表迁移（`admins`、`categories`、`shops`、`dishes`、`rankings`、`ranking_items`），`synchronize: false` 只走迁移；`updated_at` 触发器与常用索引；幂等种子脚本（管理员、8 个分类、10 家示例店铺：8 上架 / 1 待审核 / 1 下架）
- 管理员登录（bcrypt cost 10）、JWT（HS256，7 天）、`GET /api/auth/profile`、`POST /api/auth/change-password`
- 全局守卫链：限流（120 次/分钟，登录 10 次/分钟）→ JWT 鉴权（`@Public()` 白名单）→ 角色校验；启动日志打印 `Mapped {/api/...}`
- 分类管理：公开 `GET /api/categories`（仅 `active`）；管理端 CRUD、重名 409、分类下有店铺拒绝删除（409，仅 `super_admin` 可删除）
- 店铺管理：公开列表 / 详情只返回 `published` 且分类 `active`，支持关键词、分类、排序、分页；管理端分页（含状态筛选）、新增（默认 `pending`）、编辑（事务内整体替换推荐菜）、删除、上下架
- 图片上传：`POST /api/upload`，`FileInterceptor` 内存存储 + 5MB 限制、MIME / 扩展名 / 魔数三重校验，落盘 `uploads/YYYYMM/uuid.ext`，静态前缀 `/uploads`
- 数据导出 / 导入（`/api/admin/data/export|import`）与仪表盘统计（`/api/admin/dashboard`）
- 统一响应 `{code,message,data}`、统一错误过滤（400/401/403/404/409/413/429/500）、参数校验 `whitelist + forbidNonWhitelisted`
- Swagger：`/docs`（Bearer Authorize）、`/docs-json`；`npm run test:e2e` 72 项冒烟断言

### 管理后台（`admin/`，Vue 3 + Element Plus + Pinia + Vite）

- 登录页（非对称暖调 hero + 双层边框登录卡、密码可见切换、回车提交）、路由守卫与 401 自动回登录
- 仪表盘：已上架大卡 + 店铺总数 / 待审核 / 已下架 / 分类数 + 最近更新店铺
- 店铺管理：搜索 / 分类 / 状态筛选、分页表格、新增 / 编辑抽屉（封面上传预览、推荐菜动态行、标签、上下架状态）、上下架、删除二次确认
- 分类管理：卡片列表、新增 / 编辑弹窗、删除确认
- 数据页：JSON 导出、JSON 导入（文件 / 粘贴 / overwrite）、修改密码、系统信息
- 沿用暖调杂志编辑风：暖纸白画布、陶土红 + 橄榄绿、Noto Serif SC 标题、顶部悬浮胶囊导航、纸纹颗粒；通过 CSS 变量覆写 Element Plus 主题

### 用户端（`app/`，UniApp Vue 3 + Vite）

- 新增 `api/request.js`（baseUrl 优先级：设置页 > 环境变量；v0.2.1 已移除 `localhost` 硬编码默认值，超时 5s，统一解包 `{code,data}`）、`api/shop.js`（自动翻页拉取全量 100 条/页）、`utils/sync.js`
- 启动 / 刷新时同步线上已上架店铺与分类：成功写 `campus_food_shops` + `campus_food_meta`（`source=api`、`syncedAt`、`apiBase`）+ `campus_food_categories`；失败读取缓存并提示离线；无缓存回退内置示例
- 详情页按 id 请求 `GET /api/shops/:id`，成功回写缓存，失败回退缓存；推荐菜展示名称与价格
- 收藏独立存储 `campus_food_favorites`（仅存 id），读取店铺时注入 `isFavorite`；收藏页只显示已上架且在缓存中的收藏店铺
- 首页顶部状态提示（线上数据 / 本地导入 / 离线缓存 / 内置示例）与状态点；「刷新数据」与下拉刷新强制同步；v0.2 移除用户端新增 / 编辑 / 删除入口与 `edit` 页面（店铺维护在管理后台）
- 设置页重做：数据状态卡、「刷新线上数据」、「设置接口地址」（含恢复默认、校验提示）、导出收藏 JSON（`campus-food-favorites-YYYYMMDD.json`）、导入 JSON 文件 / 粘贴 / 剪贴板、「清除店铺缓存」（收藏保留）、关于（版本 `v0.2.0-test`、接口地址、最后同步、收藏数量）
- JSON 导入合并到本地缓存并标记 `source=import`，60 秒内首页不自动覆盖，之后或手动刷新以线上为准
- 悬浮胶囊导航移除「新增店铺」按钮，菜单底部显示「线上数据 · 离线缓存 · 版本号」

### Android 测试包

- `app/android/` 版本更新：`versionCode=2`、`versionName=0.2.0-test`，默认输出 `dist/campus-food-map-v0.2.0-test.apk`
- 测试证书改为持久保存 `app/android/test-keystore.jks`，重复构建签名一致（SHA-256 `eddb6dc1…f80c7`）
- 包内 H5 更新为 v0.2 用户端（334 个文件）；签名 v2/v3、`aapt dump badging`、包内 H5 手机视口加载均校验通过

### 文档与工程

- 新增 `docs/database.md`、`docs/api.md`（v0.2 全量设计）、`docker-compose.yml`
- `README.md`、`docs/deploy.md`、`docs/testing.md`、`docs/project-structure.md`、`docs/PRD.md` 同步至 v0.2；新增管理后台与 v0.2 用户端预览截图至 `docs/previews/`
- `docs/api.md` 第五节的用户端同步策略更新为「单页 100 条自动翻页、60 秒自动同步间隔、导入 60 秒内不被覆盖」

### 已知限制

- 榜单仅保留 `rankings` / `ranking_items` 表，v0.2 不提供榜单页面与接口；评价、投票、举报未开发
- 历史说明：v0.2.0 初版使用自签名 WebView 壳 APK 且默认接口地址硬编码为 `http://localhost:3000/api`；v0.2.1 已移除壳 APK 与硬编码，改为 HBuilderX 云打包 + 环境变量配置
- 用户端在线上同步成功后会以线上 `published` 数据覆盖本地缓存，本地导入的店铺仅作离线 / 备份用途

## v0.1.0-test（2026-12-27）

本地测试版，仅包含 UniApp 用户端，未启用后端与管理后台。

- 店铺列表、店铺详情、新增/编辑/删除（本地存储 `campus_food_shops`）
- 搜索（店名、位置、推荐菜、标签）、8 分类筛选、综合/评分/价格升序/价格降序排序
- 收藏与取消收藏、收藏列表页
- 「今天吃什么」随机推荐（仅从当前筛选结果抽取，支持再抽一次与跳转详情）
- JSON 导出、文件/粘贴文本导入与逐条校验、恢复示例数据、清除本地数据二次确认
- 交付 H5 静态包与 Android 测试包：直出可安装 `dist/campus-food-map-v0.1.0-test.apk`（自签名测试证书，内嵌 H5，支持原生 JSON 导入导出），同时保留 HBuilderX + DCloud 公共测试证书云打包配置与操作手册

### UI 重构（暖调杂志编辑风）

- 画布改为暖纸白 `#F6F1E7`，文字改为深自然暗色墨色 `#2A2420`（不使用纯黑），主色为陶土红 `#B5462C` + 橄榄绿 `#5F6B3A`，叠加极淡固定纸纹颗粒（opacity 0.03）
- 排版：标题 Noto Serif SC，正文 Plus Jakarta Sans + Noto Sans SC（`@fontsource` 本地打包，按 unicode-range 切片按需加载）；价格、评分、时间、计数统一 `tabular-nums`
- 导航由底部 TabBar 改为顶部居中悬浮毛玻璃胶囊（Fluid Island）：手机端汉堡图标变形为 `X` 并展开全屏毛玻璃菜单，条目错落入场；桌面端胶囊内展开内联链接
- 卡片、内容面板、图片框改为双层嵌套边框（Double-Bezel）；主按钮改为内嵌圆形图标底托的药丸按钮（Button-in-Button）
- 首页改为「左核心大字 + 右定制视觉」非对称首屏，目录区按「重点大卡 7 列 + 次级卡片 5 列」交替排布；桌面端区块上下留白 96px，手机端折叠单列
- 全部图标替换为 1.5px 超细线性 SVG（`components/cf-icon`），移除原有位图 TabBar 图标与 Emoji 图标
- 结构与交互仍遵循 Ant Design 规范：间距 4n、控件高度 32/40/52、点击热区 ≥ 40px、表单校验与二次确认语义
- 设计预览见 `docs/previews/`

### Android 测试包（直出）

- 新增 `app/android/` 壳工程（AndroidManifest、MainActivity、AssetsHttpServer、各密度图标、启动页与 `build-apk.sh`）
- 通过 Android SDK 34 构建并签名 `dist/campus-food-map-v0.1.0-test.apk`（约 17 MB，minSdk 26 / targetSdk 34，APK v2/v3 签名）
- 应用内本地 HTTP 服务加载内嵌 H5，保证 `localStorage` 持久化；原生桥接 `.json` 文件选择器导入与公共下载目录导出；浅色状态栏、暖纸白启动页
- 完成 `apksigner verify`、`aapt dump badging`、包内资源完整性及手机视口 + JS 桥模拟验证
- 签名采用自签名测试证书（DCloud 公共测试证书须经 HBuilderX 云打包签发），仅用于测试人员安装

### 已知限制

- 数据仅保存在当前设备本地，不同设备不自动同步；清除浏览器/应用数据会丢失店铺
- 直出 APK 支持系统文件选择器导入；HBuilderX 云打包版以粘贴 JSON / 读取剪贴板导入
- 测试版 APK 仅用于测试人员安装，不作为正式版发布

## 后续计划

- `v0.3.0`：榜单模块（创建、添加店铺、排序、推荐理由、草稿 / 发布 / 下线；公开只读已发布榜单）
- `v0.4.0`：评价、投票、举报、公告与数据统计
