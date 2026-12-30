# 校园食集（Campus Eats） · v0.9.8

收录校内食堂窗口、校内小吃与周边餐饮。系统由三端组成：

| 模块                | 技术栈                                     | 目录        | 默认地址                                         |
| ----------------- | --------------------------------------- | --------- | -------------------------------------------- |
| 用户端（H5 + Android） | UniApp（Vue 3 + Vite，原生页面）               | `app/`    | H5 开发 `http://localhost:5174`                |
| 管理后台              | Vue 3 + Element Plus + Vite + Pinia     | `admin/`  | 开发 `http://localhost:5173`                   |
| 后端 API            | NestJS 11 + TypeORM 0.3 + PostgreSQL 16 | `server/` | `http://localhost:3000/api`（Swagger `/docs`） |

**v0.9 范围**（当前版本）：在 v0.8.0 基础上新增**关闭匿名展示与账号昵称规范、暂无评分语义、用户半星评分与评价、管理员平台测评、评分审核与审计记录、自动榜单（高分榜 / 人气榜 / 好评榜 / 编辑推荐榜）、榜单规则与发布管理、帖子置顶有效期、后台用户管理（禁言 / 封禁 / 评分权限）与管理后台操作日志**：

- **关闭匿名展示**：帖子、评论、评价与评分记录统一显示 `profiles.nickname`（未设置显示「未设置昵称」）；不再展示「匿名用户 / 匿名同学」，不提供匿名发布选项；昵称由后端按当前登录账号写入，前端传入 `author_name / author_id` 被忽略或白名单拒绝；修改昵称后新内容使用新昵称；未设置昵称时客户端与后端均先引导完善资料；不公开手机号、邮箱等敏感信息；游客可浏览公开内容但不能发帖、评论、评分、投票、关注或发送私信
- **用户评分**：登录用户对同一店铺仅一条有效评分（`shop_ratings`，`(shop_id, user_id)` 唯一），评分为 1–5 支持 0.5 半星，可填写 / 修改 / 删除自己的文字评价；游客可查看评分、评价与汇总；后端校验分值，前端只提交 `score / review`（禁止 `rating / ranking / author_name`，白名单拒绝）；平均分、评分人数、星级分布与当前用户评分由后端实时按 `status=active` 计算，隐藏 / 删除 / 恢复后立即重算；**无有效评分时 `averageScore / averageRating / user_rating` 为 `null`、人数为 0，前端显示「暂无评分」且不显示 `0.0`，不使用默认 / 模拟评分或平台测评代替；评分人数 0 不显示星级分布与评价内容；无有效评分店铺不进入高分榜**
- **管理员平台测评**：`admin_shop_ratings` 与用户评分分开存储，`(shop_id, admin_id)` 唯一；管理员可设置 / 修改 / 删除平台测评（必须填写原因并写入审计表），不能修改普通用户评分分值与内容；店铺详情同时展示学生评分与平台测评（平台测评独立标注）；高分榜默认只统计用户评分，编辑推荐榜使用平台测评，是否计入综合分由榜单规则 `includeAdminRating` 决定且必须公开计算方式
- **恶意评分处理**：管理员可隐藏 / 删除 / 恢复疑似恶意评分（必须填写原因，删除由管理后台二次确认），不能直接修改用户分值；普通用户不能删除 / 修改他人评分；`shop_rating_audit` 记录操作人、店铺、评分、操作类型、旧 / 新分值、原因与时间；处理结果可发送站内通知；严重违规账号可限制评分权限（`user_admin_status.rating_allowed / profiles.can_rate = false`）
- **自动榜单**：`rankings` 增加 `type / rule_config / calculation_note`，支持高分榜（用户有效评分，无评分或人数不足不进榜）、人气榜（收藏 + 浏览 + 评价）、好评榜（近期评分）、编辑推荐榜（平台测评）；管理员可创建 / 编辑规则（分类、时间范围、最少评分人数、榜单数量、权重）/ 发布 / 下架；评分变化、隐藏 / 删除与店铺下架后实时重算并从公开榜单移除；管理员不能改用户评分、不能直接指定第一名；公开榜单只返回 `published` 店铺且带后端计算的 `rank` / `score`；规则详见 [`docs/ranking.md`](docs/ranking.md)
- **帖子管理与置顶有效期**：管理员可查看全部帖子、隐藏 / 恢复 / 删除、置顶 / 取消置顶（支持有效期 `pinExpiresAt`，过期自动取消）、加精 / 取消加精；隐藏或删除帖子自动取消置顶且不能再置顶；置顶帖在社区首页优先显示；普通用户不能置顶 / 加精；操作写入操作日志
- **后台用户管理**：`GET /api/admin/users` 列表（ID / 昵称 / 头像 / 注册时间 / 最近登录时间 / 账号状态 / 帖子 / 评论 / 评分 / 举报数量），支持昵称或用户 ID 搜索、注册时间与状态筛选；查看用户帖子 / 评论 / 评分 / 举报 / 违规记录 / 操作日志；可禁止 / 恢复评分、禁言 / 解除禁言、封禁 / 解除封禁（原因必填并写操作日志）；被禁言 / 封禁用户不能发帖、评论、评分、投票、发私信，被封禁用户不能登录；不显示手机号、邮箱、密码、登录凭证与私信内容；管理员不能修改用户密码或导出敏感数据；普通用户 403、未登录 401
- **管理后台新增**：评分审核与评价管理（`/ratings`）、平台测评（`/platform-ratings`）、榜单规则与发布管理（`/rankings` 增强）、用户管理（`/users`）、操作日志（`/operation-logs`）；帖子管理新增隐藏与置顶有效期；保留店铺审核、店铺管理、分类管理、社区统计、商家认领审核、管理员信息、退出登录、举报处理
- **数据库与 RLS**：新增迁移 `server/sql/migrations/20261229_v0_9_0_ratings_rankings.sql`（单事务、可重复执行，执行前必须先备份），新增 `shop_ratings / admin_shop_ratings / shop_rating_audit / user_admin_status / admin_operation_logs`，`posts.pin_expires_at`、`shops.view_count`、`profiles.can_rate`、`profiles.last_login_at`；触发器保护 `profiles.role`（管理员角色只能由数据库配置）；RLS 增加账号写权限 / 评分权限校验并移除管理员读私信策略；既有 `shop_reviews`（v0.6 店铺审核记录）保持不覆盖，v0.9 文字评价存于 `shop_ratings.review`；不覆盖现有店铺、榜单、账号、帖子、评论与评价数据
- **版本号统一 `0.9.7`**（`versionName v0.9.7` / `versionCode 907`，后端 `/health` 同为 `0.9.7`）；交付、迁移、测试与部署说明见 [`docs/deploy-status-v0.9.0.md`](docs/deploy-status-v0.9.0.md)（验收 89 项、RLS 57 项全部通过；Trae 预览站点为上一轮构建，修订版需重新构建部署）

**v0.9 功能聚合与消息提醒（当前 v0.9.0 增量）**：

- **四模块聚合**：用户端整合为「首页 / 社区 / 消息 / 我的」四个主要模块，底部悬浮 Double-Bezel 导航显示消息未读数量，超过 99 显示 `99+`，新通知到达时图标轻微提示、角标数字平滑增加；首页含店铺推荐、分类和榜单；社区含帖子、评论、点赞、收藏；消息含私信、通知和互动提醒；我的含个人资料、我的评价、关注和商家认领
- **消息提醒**：新增 `notification_settings`、`announcements` 表与 `notifications` 增量字段（`event_key / related_uuid / extra / read_at`）；支持评论、点赞、回复、关注、商家认领、评价审核、账号处罚和社区公告通知；同一事件仅一条通知（`uq_notifications_event` + `ON CONFLICT DO NOTHING`），已读不重复提醒；单条已读、全部已读、未读数量接口；用户可关闭评论 / 点赞 / 回复 / 关注 / 认领 / 公告通知，账号处罚与评价审核系统通知不可关闭；游客不能接收或查看个人通知，用户只能查看自己的通知
- **实时提醒**：登录后通过 SSE `/api/notifications/stream` 建立实时连接（也支持 `?token=` 查询参数），推送通知与私信事件；页面在前台显示轻量提示、在后台尝试系统通知；网络断开后指数退避自动重连并支持轮询降级；未读数量以服务端返回为准
- **私信增强**：保留原私信能力，第一版仅文本消息；用户只能查看自己参与的会话与消息；`sender_id` 由后端按登录用户生成并忽略前端传入；禁言 / 封禁用户不能发送私信；管理员不能查看普通用户私信（举报记录固定脱敏，RLS 移除管理员读取策略）
- **管理后台**：新增「公告与通知」页（发布社区公告、公告发布记录、通知发送记录筛选）；保留举报记录、评价审核 / 评价管理、帖子管理、商家认领、榜单管理、用户管理；管理员不能修改用户评分、不能直接指定榜单第一名、不查看私信正文、不显示手机号 / 邮箱 / 密码 / 登录凭证
- **接口与迁移**：新增/增强 `/api/notifications`、`/api/notifications/unread-count`、`/api/notifications/stream`、`/api/notification-settings`、`/api/conversations` 系列、`/api/ratings/mine`、`/api/admin/notifications`、`/api/admin/notifications/announcements`；迁移 `server/sql/migrations/20261229_v0_9_0_notifications_realtime.sql`（执行前备份、可重复执行，不覆盖现有数据）
- **测试**：`server/scripts/acceptance-v0_9_0-messages.py` 37 项全部通过；`server/scripts/rls-v0_9_0-messages-test.py` 23 项全部通过；三端构建、红线扫描与 `/health` 检查通过

**v0.9.8 电脑版 / 手机版双端布局（2026-12-30）**：

- 新增 `/pc` 与 `/m` 入口与双端页面：电脑版三栏（左导航 / 中内容 / 右辅助栏，1200–1280 内容区），手机版单列 + 底部导航
- 根路径按屏幕宽度、UA 或用户选择进入对应版本，切换入口在电脑版页头与手机端设置页；选择写入 localStorage 与 Cookie
- 电脑端店铺详情使用标签页与多列推荐菜卡片，手机端为纵向卡片；发帖页两端都只保留板块选择
- 后台电脑端保留侧边栏 / 表格 / 审核详情，手机端仅保留查看与单条审核，复杂筛选与批量操作提示前往电脑端
- 无人均显示「暂无人均」、无评分显示「暂无评分」；评分交互与统一审核中心沿用 v0.9.7
- 电脑版新增榜单列表与详情、收藏、消息（站内短信 + 私信）、我的评价页面，左侧导航与右栏入口同步更新
- 手机版社区以气泡「板块分类」打开半屏板块选择面板（不跳页），选择后直接切换板块帖子；电脑版社区不设该入口（右栏热门板块可直接进入板块页）
- 图片上传统一压缩：原图最大宽 1200px、缩略图 400px（文件名带 `_v1` 版本号，静态缓存 30 天）；列表用缩略图 + 懒加载 + 占位/失败提示，详情页用原图，点击图片预览原图；旧图片保留原地址
- 电脑端统一左侧导航，社区 / 板块 / 帖子详情为三栏，榜单 / 收藏 / 消息为两栏；社区右栏改为全站帖子排行与热门板块
- 手机版社区同步调整：标签只保留推荐 / 最新 / 热门 / 关注，移除固定分类与编辑精选 / 热门讨论模块，帖子标签显示所属板块

**v0.9.7 统一审核中心与评分交互（2026-12-30）**：

- 管理后台新增「统一审核中心」：聚合新店铺 / 推荐菜 / 人均建议 / 店铺修改 / 举报 / 评价申诉 / 投票举报，支持筛选、批量处理、常用驳回原因、审核草稿、快捷键与下一条跳转；工作台首页展示待审核 / 今日新增 / 高优先级 / 已超时
- 新增店铺聚合审核页：店铺信息、当前人均、待审核推荐菜、人均建议合并统计、已通过内容、历史记录与相关举报同页处理；正式人均只由管理员逐条确认
- 发帖页移除分类选择，只保留板块并强制选择启用板块（只提交 `boardId`）；历史帖子分类与板块不受影响
- 评分卡片精简为星级 + 评价 + 按钮，按钮收进卡片内紧凑单行排列，不再有辅助说明小字
- 店铺评分改为「选星级 → 提交」两步：提交成功显示星级与评价并切换「修改评分」，支持保存 / 取消 / 删除，防重复提交，失败保留输入；修改与删除走 `/ratings/me`
- 新增角色 `reviewer`（审核员）与 `operator`（运营），与管理员 / 超级管理员分级；迁移 `server/sql/migrations/20261230_v0_9_7_review_center.sql`（执行前备份）

**v0.9.6 板块级发帖审核（2026-12-30）**：

- 板块可开启「发帖需要审核」：新帖进入 `pending`，不公开、不推送；作者在「我的帖子」看到审核中 / 驳回原因，可编辑后重新提交
- 管理后台社区管理新增待审核 / 已驳回筛选与审核通过 / 驳回（必填原因）；结果写入 `post_review` 站内短信与管理员操作日志
- 公开接口与详情仅返回 `published`，待审核 / 已驳回仅作者本人与管理员可见
- 迁移 `server/sql/migrations/20261230_v0_9_6_post_approval.sql`（执行前备份）

**v0.9.5 帖子板块（2026-12-30）**：

- 新增 `post_boards` 与 `posts.board_id / board_name_snapshot`；管理后台「帖子板块」支持新增、编辑名称 / 简介 / 图标 / 排序、启停与上下移动排序；正在使用的板块只能停用，删除前展示关联帖子数并要求原因与二次确认
- 发帖必须选择启用中的板块（只提交 `boardId`，`boardName` 被白名单拒绝）；社区首页新增板块筛选与帖子数；帖子详情显示所属板块并可跳转
- 历史帖子按发帖时的板块名称快照展示，板块改名 / 停用不影响历史内容；公开接口与 RLS 只返回启用板块
- 迁移 `server/sql/migrations/20261230_v0_9_5_post_boards.sql`（执行前备份），文档见 `docs/api.md`、`docs/database.md`

**v0.9.4 后端性能定位与优化（2026-12-29）**：

- 定位：慢的主因是远程数据库往返约 180ms/次叠加每请求多次串行查询，其次是缺少缓存与冷启动；实测单条 SQL 0.01–0.14ms，不存在缺索引/全表扫描，RLS 对后端连接不生效
- 可观测：`/health` 返回数据库往返耗时、连接池配置、冷/热请求 p50/p95、平均每请求 SQL 条数；新增管理员诊断接口 `/api/admin/diagnostics/metrics|pool`；慢接口与慢查询日志
- 优化：店铺/分类/榜单/投票 30 秒短缓存（写请求即失效）；评分汇总改为 `shop_rating_stats` 预计算 + 触发器；店铺详情与互动统计查询并行；连接池默认 10 + `keepAlive`；补充高频索引；上传静态资源 7 天强缓存
- 前端：启动预热 `/health`、首页加载态、未读轮询 15s→60s（兜底校准 180s，页面隐藏不轮询）
- 迁移：`server/sql/migrations/20261230_v0_9_4_perf_rating_stats_indexes.sql`（执行前备份）
- 部署区域：Railway 服务改为 `ams`（europe-west4），与 Supabase `eu-west-1` 同区，数据库往返 180ms → 22.8ms，热请求服务端 p50 → 2.7ms

**v0.9.3 社区投票举报与后台处理（2026-12-29）**：

- 新增投票 / 投票选项 / 所属帖子 / 投票评论举报入口与「我的举报」；游客仅可浏览（投票、举报返回 `401`）；同一用户对同一对象仅一条有效举报（`409`）；举报原因包含垃圾广告 / 虚假信息 / 违规内容 / 恶意诱导 / 人身攻击 / 其他
- 管理后台新增「投票举报」：查看投票、选项、所属帖子、举报人与状态；支持受理、驳回（必填原因）、隐藏 / 恢复投票、删除投票、删除单个选项、删除所属帖子；删除前展示影响范围、必填原因并二次确认；不修改票数、不替用户投票；所有动作写入管理员操作日志
- 删除投票在事务内同步处理选项、投票记录与举报工单，不删除所属帖子；删除单个选项同步清理对应投票记录；处理完成后同一事务更新工单并发送 `poll_report_result` 站内短信（举报对象、处理结果、原因、时间、详情入口），进入「消息 → 站内短信」
- 新增迁移 `server/sql/migrations/20261230_v0_9_3_poll_reports.sql`（`polls / poll_options / poll_votes / poll_reports` + RLS，执行前备份，不删除现有帖子、评论、店铺、评价与旧投票数据），接口与表结构见 [`docs/api.md`](docs/api.md)、[`docs/database.md`](docs/database.md)

**v0.9.2 站内短信与测试账号删除（2026-12-29）**：

- **站内短信**：管理员完成店铺审核、商家认领、举报处理、评价隐藏 / 删除 / 恢复、评价申诉、账号处罚后由后端自动生成站内短信；消息页分为「全部 / 互动 / 站内短信 / 私信」四 Tab；短信包含事项类型、状态、关联对象、处理结果、原因、时间与详情入口；驳回必填原因，通过可填可选说明；新增 `GET /api/notifications/:id` 与未读分组统计；底部未读角标 >99 显示 `99+`；站内短信与账号处罚等必要消息不可关闭，互动消息可在设置中开关
- **评价申诉**：新增 `rating_appeals` 表与 `POST /api/ratings/:id/appeal`、`GET /api/ratings/appeals/mine`、`GET /api/admin/rating-appeals`、`PATCH /api/admin/rating-appeals/:id`；通过恢复评价展示并重算评分
- **测试账号删除**：仅管理员可用；`profiles.is_test_account` 明确标记测试账号，正式用户 / 管理员 / 存在正式内容的账号禁止物理删除并提示使用停用或注销；删除前展示账号资料与 10 项影响范围、必填原因并二次确认；事务内先备份快照与删除记录再清理关联数据，不删除店铺、榜单与正式评价数据；支持批量删除与删除记录查询；保留停用、禁言、封禁与注销
- **迁移与验证**：`server/sql/migrations/20261230_v0_9_2_messages_test_accounts.sql`（执行前已备份生产数据，可重复执行，不删除现有消息与业务数据）；接口与表结构说明见 [`docs/api.md`](docs/api.md)、[`docs/database.md`](docs/database.md)

**v0.8 范围**：原计划 v0.8 功能与 v0.9 功能统一合并发布为 **v0.8.0**（不再单独标记 v0.9），在 v0.7 基础上完成社区增强、**私信、关注、站内通知、商家认领与管理后台扩展**：

- **社区增强**：帖子支持图片（`images TEXT[]`，最多 9 张，公开图片上传接口）、分类（`food / shop / help`）、置顶（`isPinned`）与加精（`isFeatured`）；公开列表支持 `category / sort(latest|hot|recommended) / feed(following)`，置顶优先；社区首页新增「关注」内容流（需登录，显示已关注用户发布的帖子）；保留帖子收藏与投票能力（沿用客户端本地收藏状态与既有投票表）
- **私信**：登录用户可向其他已存在用户（普通用户或管理员）发起会话并发送文本消息；游客不可用；只能查看自己参与的会话与消息；会话列表显示对方昵称、最后一条消息与时间、未读数；支持历史消息、文本发送、标记已读；禁止向自己发送私信；`sender_id` 由后端按登录用户生成（忽略前端传入）；第一版不实现语音、视频、文件传输；管理员仅能在举报处理中查看被举报私信内容
- **关注**：登录用户可关注 / 取消关注其他用户（不能关注自己）；个人主页显示关注数、粉丝数与公开帖子；支持关注列表 / 粉丝列表；新帖子发布后向粉丝生成站内通知；第一版不做关注审核；后端强制校验，前端隐藏按钮不替代权限
- **站内通知**：新增 `notifications` 表与 `/api/notifications` 接口（列表 / 单条已读 / 全部已读），通知来源含新帖发布（粉丝）、商家认领审核结果（通过 / 驳回 / 解除）；用户端新增站内通知页与未读角标
- **商家认领**：登录用户可选择已有已上架店铺提交认领申请（contact / reason，状态 `pending`）；同一店铺仅允许一个 `approved` 认领者，同一用户对同一店铺不可重复有效申请；管理员审核通过后绑定申请人账号并通知，驳回需填写原因并通知，管理员可解除认领；已认领店铺显示「已认证商家」标识；商家仅可维护已认领店铺基础信息，不可修改公开状态 / 分类与审核其他店铺；前端传入的 `user_id / applicant_id` 一律忽略，由后端按登录账号生成
- **管理后台**：新增「私信举报」页（按 `targetType=message` 查看举报并处理 / 驳回 / 删除违规私信）、「商家认领」页（待审核 / 已认证商家 / 已驳回 / 已解除 / 全部，通过 / 驳回 / 解除与详情抽屉）、「关注关系」页（只读查看与搜索）；社区管理新增帖子置顶 / 加精操作；数据概览新增社区、关注与商家统计；保留店铺审核 / 店铺管理 / 榜单管理 / 帖子管理 / 评论管理 / 举报管理 / 分类管理 / 管理员信息 / 退出登录
- **数据库与 RLS**：新增迁移 `server/sql/migrations/20261229_v0_8_0_social_merchant.sql`（单事务、可重复执行，执行前必须先备份），新增 `conversations / conversation_participants / messages / user_follows / shop_claims / notifications` 6 张表及 `posts` 增强字段、`reports` 支持 `message` 目标；完整 RLS（普通用户仅能访问自己的会话 / 消息 / 关注 / 认领 / 通知；消息正文不可由客户端篡改；管理员经 `is_admin()`）；不覆盖现有店铺、榜单、账号、帖子与评论数据
- **版本号统一 `0.8.0`**（`versionName v0.8.0` / `versionCode 800`）；交付、迁移、测试与部署说明见 [`docs/deploy-status-v0.8.0.md`](docs/deploy-status-v0.8.0.md)

**v0.7 范围**：项目更名为 **校园食集（Campus Eats）**，在 v0.6 基础上新增**登录优先启动、榜单调整、社区 / 投票 / 举报、发帖昵称规范化与管理员信息页**（需求文档标注的 v0.4.0 为历史里程碑；仓库基线已是 v0.6.0 且历史已有 v0.4.0，为避免版本号倒退统一发布为 `v0.7.0`）：

- **启动流程**：`pages.json` 首个页面调整为登录注册页（`pages/login/index`，提供登录 / 注册 / 游客登录）；已登录用户自动进入首页；游客登录后可浏览店铺、全部榜单、社区帖子与评论；退出登录返回登录页；保留管理员不开放注册
- **榜单调整**：首页不再展示「最新榜单」横向栏，仅保留店铺搜索、分类筛选、店铺列表、今天吃什么、上传店铺；「全部榜单」页展示所有已发布榜单，并把「最新榜单」作为其中一个切换项；榜单详情仍只展示 `published` 店铺；保留原有榜单数据与管理后台榜单管理
- **发帖昵称（author_id / author_name）**：`posts` / `post_comments` 保存 `author_id` 与后端生成的冗余 `author_name`；发帖 / 评论昵称始终取当前登录账号 `profiles.nickname`，忽略前端传入的 `author_name / authorName`，禁止伪造作者；无昵称时返回 400 提示先到个人资料完善；发帖页无昵称输入框，仅只读展示当前账号昵称；注册未填昵称默认使用邮箱前缀；修改昵称在个人中心完成，新帖子使用新昵称
- **社区**：新增 `posts / post_comments / post_likes`，支持发帖、查看列表与详情、评论、点赞、编辑 / 删除自己的帖子、删除自己的评论、举报帖子 / 评论；游客可浏览帖子与评论；发帖、评论、点赞、举报等需登录；第一版不支持多层评论、私信、关注与图片上传
- **投票**：新增帖子投票 `votes / vote_options / vote_records`（`vote_records(user_id, vote_id)` 唯一），支持创建投票、查看投票、登录后投票、查看结果、同一用户同一投票只能投一次；旧店铺人气投票表 `votes` 重命名为 `shop_votes` 保留历史数据；新增投票列表 / 详情页
- **权限与登录回跳**：评论、收藏、投票、发帖、点赞、举报、上传店铺、查看我的收藏、查看我的帖子必须登录；未登录点击受限功能时跳转登录页并记录当前页面与待续操作，登录成功后返回原页面并继续原操作；后端全局 `JwtAuthGuard` 校验登录，管理接口继续校验管理员角色，普通用户不能调用管理接口
- **管理后台**：新增「社区管理」页（帖子管理 / 评论管理 / 举报管理），支持查看举报原因、删除 / 下架违规帖子与评论、标记已处理 / 驳回举报、恢复帖子；新增「管理员信息」页（账号资料 / 角色 / 修改密码 / 切换到用户端 / 退出登录）；普通用户登录管理后台会被拒绝并跳转用户端；继续保留店铺审核、店铺管理、榜单管理、分类管理与退出登录
- **数据库与 RLS**：新增迁移 `server/sql/migrations/20261228_v0_7_0_community_posts_votes.sql` 与 `20261228_v0_7_0_author_nickname.sql`；新增 `posts / post_comments / post_likes / votes / vote_options / vote_records / reports` 七张表，帖子 / 评论补齐 `author_id / author_name`、外键、一致性约束与 RLS 防伪造策略；`posts.author_id` / `user_id` 额外关联 `auth.users`；公开内容只返回正常状态；不删除现有店铺、榜单、评价、收藏与账号数据
- **版本号统一 `0.7.0`**（`versionName v0.7.0` / `versionCode 700`）；v0.7 线上部署前需先在 Supabase 备份并执行迁移 SQL，再部署新后端与前端（详见 [`docs/deploy-status-v0.7.0.md`](docs/deploy-status-v0.7.0.md)）

**v0.6 范围**：在 v0.5 基础上接入 **Supabase Auth 云端账号系统**（采用**方案 A**：用户与管理员统一使用 Supabase Auth，管理员角色保存在 `profiles.role`，NestJS 校验 Supabase JWT 并校验管理员角色）：

- **账号体系**：邮箱 + 密码注册 / 登录 / 退出 / 刷新会话（Supabase Auth 管理密码与云端会话，暂不支持手机号短信登录）；新增 `profiles`（`id → auth.users`、`nickname`、`avatar_url`、`role` 默认 `user`、时间戳）与注册触发器；保留**游客浏览模式**；**管理员不开放注册**，角色仅由数据库配置
- **用户资料与我的提交**：`GET/PATCH /api/auth/profile`、`POST /api/auth/change-password`；用户端新增登录页、注册页、个人中心、我的提交页；上传店铺改为**必须登录**（未登录点击提示登录），新店铺固定 `pending / source=user / submitted_by=当前用户`，同一用户 10 分钟最多 5 次；「我的提交」按账号隔离并展示驳回原因与 `shop_reviews` 审核记录
- **云端收藏**：新增 `favorites` 表（`user_id + shop_id` 唯一）与 `GET/POST/DELETE /api/favorites`、`PUT /api/favorites/sync`；登录后自动把本地收藏并入云端并以云端为准，离线仍读取本地缓存并保留未同步标记
- **数据库与 RLS**：新增 `profiles`、`shop_reviews`、`favorites`；`shops` 新增 `submitted_by`，`reviewed_by` 调整为 `profiles(id)`；配置 Supabase RLS（游客只读 published 店铺 / 榜单 / 评价；普通用户仅能提交 pending 店铺、查看自己的提交与审核记录、管理自己的收藏、更新自己的昵称头像；管理员通过 `is_admin()` 审核店铺与管理榜单；角色列不可被客户端修改）；正式迁移 SQL `server/sql/migrations/20261228_v0_6_0_supabase_auth_accounts.sql`
- **管理后台**：登录改为 Supabase Auth 邮箱密码并校验管理员角色（普通用户无法进入，后端管理接口同样返回 403）；店铺审核页与详情展示提交用户昵称 / 审核人 / 审核记录；继续支持榜单管理、评价投票、分类与数据备份
- **权限说明**：公开接口继续只返回 `published` 店铺与已发布榜单；用户接口与管理接口均通过 Supabase JWT 鉴权，前端隐藏按钮不替代后端校验（详见 `docs/api.md` 与 `docs/database.md`）
- 版本号统一 `0.6.0`（`versionName v0.6.0` / `versionCode 600`）；任务交付中「当前版本 v0.3.0」为旧模板残留，实际仓库基线为 v0.6.0（v0.7.0 已统一升级为 `0.7.0` / `versionName v0.7.0` / `versionCode 700`）

**v0.4 范围**：在 v0.3（店铺审核、榜单管理）基础上，新增**评价与投票模块**：

- **店铺评价**：新增 `reviews` 表（`device_id`、`nickname`、`rating` 1–5、`content`、`status published/hidden`、`reply`、`replied_at`）；公开接口 `GET/POST /api/shops/:id/reviews`（仅展示 `published` 评价，分页）；同一设备对同一店铺每个 Asia/Shanghai 自然日限 1 条；管理端可隐藏 / 恢复 / 回复 / 清空回复 / 删除，设备标识脱敏为「首 4 + `****` + 末 4」。
- **人气投票**：新增 `votes` 表（`vote_date DATE`，唯一约束 `uq_vote_shop_device_date (shop_id, device_id, vote_date)`）；公开接口 `POST /api/shops/:id/vote`、`DELETE /api/shops/:id/vote?deviceId=`；同一设备每店每天 1 票，仅可取消今日票，取消后可重投；管理端 `GET /api/admin/votes/stats` 提供累计 / 今日票数汇总与店铺排名。
- **聚合统计**：店铺列表 / 详情 / 管理端返回 `voteCount / todayVoteCount / reviewCount / reviewAvg`，详情带 `deviceId` 时返回 `hasVotedToday`；数据概览新增 `reviewTotal / hiddenReviews / voteTotal`。
- **管理后台**新增「评价与投票」页（评价管理 + 投票统计两个 Tab）；**用户端**店铺详情页内嵌「人气投票」面板与「同学评价」区（提交评价、分页加载、店家回复、离线缓存与失败重试）。
- 正式迁移 SQL `server/sql/migrations/20261228_v0_4_0_reviews_and_votes.sql`，生产固定 `synchronize: false`。

**v0.3 范围**：在 v0.2（管理员登录 JWT、分类管理、店铺增删改查、图片上传、JSON 导入导出、Swagger、公开接口只返回 `published`、用户端 API + 本地缓存 + 收藏）基础上，新增：

- **店铺后台审核**：状态 `pending / published / rejected / offline`；`shops` 表新增 `review_note / reviewed_at / reviewed_by`；新增店铺固定 `pending`，必须经管理员审核通过才公开；驳回原因必填；已上架 / 已驳回店铺编辑后重新进入 `pending` 并从公开接口隐藏；下架变为 `offline`，可重新提交审核；历史 `published` 店铺保持上架；正式迁移 SQL 见 `server/sql/migrations/20261228_v0_3_0_shop_review_and_rankings.sql`，生产固定 `synchronize: false`。
- **榜单管理系统**：`rankings`（`draft / published / offline`，`sort`、`cover_image`）与 `ranking_items`（唯一约束 `uq_ranking_shop`，`reason`、`sort`）；公开接口 `GET /api/rankings`、`GET /api/rankings/:id` 只返回已发布榜单与已上架店铺；管理端全套榜单 / 条目接口（JWT），发布前校验标题、至少一个店铺、全部店铺已上架；删除榜单或删除店铺会同步清理条目；管理后台新增「榜单管理」，用户端新增首页榜单模块、榜单列表页与榜单详情页。
- 统一响应 `{ code, message, data }` 与错误码 `400 / 401 / 403 / 404 / 409 / 500`（及上传限流相关 413 / 429），管理接口全部 JWT 且不返回密码哈希、JWT 密钥或内部堆栈。

> **v0.2.0-test 打包基线说明（含 v0.2.1 修复）**：移除了 v0.1/v0.2 初版中基于 WebView + 本地 HTTP 服务的 Android 壳工程（它会加载 `http://127.0.0.1:<随机端口>/index.html`，导致 `net::ERR_HTTP_RESPONSE_CODE_FAILURE`）。当前 `app/` 是纯 UniApp 原生工程：v0.7.0 起 `pages.json` 第一个页面为登录页 `pages/login/index`（已登录自动进入首页 `pages/index/index`，游客可点击「游客登录」进入首页），没有 `<web-view>`，数据通过 `uni.request` 访问 NestJS API；接口地址全部由环境变量配置。Android 安装包请使用 HBuilderX 真机运行或云打包生成（见下文与 `docs/deploy.md`）。
>
> **v0.9.0 部署（Trae 托管，2026-12-29，上一轮预览构建；修订版待重新部署）**：3 个站点均为所有人可见，后端内嵌 PGlite 预览库（重启 / 重新部署后数据可能重置），不触碰原生产数据。访问地址：
> - 管理后台 <https://37snojk2tiz4kjy6lwk.traesite.cn>
> - 用户端 H5 <https://37snojmhswo7wu1tal3.traesite.cn>
> - 后端 API <https://37snojigy2wjity9dao.traesite.cn>（健康检查 `/health`，`version: "0.9.0"`）
>
> **原线上部署（v0.2.0-test / v0.3.0 已验收；v0.4.0 已升级部署，当前仍为 v0.7.0）**：GitHub 公开仓库 → Supabase PostgreSQL → Railway（NestJS，新加坡 `asia-southeast1`）→ Cloudflare Pages（管理后台 / H5 两个独立站点）。线上地址：
> - 管理后台 <https://campus-food-map-admin.pages.dev>
> - 用户端 H5 <https://campus-food-map-h5.pages.dev>
> - 后端 API <https://campus-food-map-api-production.up.railway.app>（健康检查 `/health`）
>
> 原计划使用 Render，但其创建服务强制绑定信用卡（`402 Payment information is required`），故后端改用无需绑卡的 Railway；仓库内 `render.yaml` 保留作备用蓝图。v0.2 线上记录（接口 17/17、管理后台 7/7、H5 14/14）见 [`docs/deploy-status-v0.2.0-test.md`](docs/deploy-status-v0.2.0-test.md)；v0.3.0 记录（接口 36/36、管理后台 18/18、H5 14/14、APK）见 [`docs/deploy-status-v0.3.0.md`](docs/deploy-status-v0.3.0.md)；**v0.4.0 升级部署与线上测试以及 Android 云端证书云打包产物 `release/campus-food-map-v0.4.0.apk` 见 [`docs/deploy-status-v0.4.0.md`](docs/deploy-status-v0.4.0.md)**。`docs/deploy-free.md` 仍保留 Render 版免费部署步骤作为参考。

## 本地运行步骤

### 0. 环境要求

- Node.js 20+（验证环境 Node 22）与 npm
- PostgreSQL 16（可用 Docker；也可使用本机 PostgreSQL，建库 `campus_food`）。本地与生产 Supabase 使用同一套 PostgreSQL 表结构与查询，当前未启用 SQLite 分支
- Android 真机调试 / 云打包：安装 [HBuilderX](https://www.dcloud.io/hbuilderx.html)（App 开发版）并登录 DCloud 账号

### 1. 启动 PostgreSQL

```bash
docker compose up -d postgres
```

`docker-compose.yml` 提供 `postgres:16-alpine`：`postgres / postgres`，端口 `5432`，库名 `campus_food`。不使用 Docker 时：

```bash
docker run -d --name campus-pg \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=campus_food \
  -p 5432:5432 -v campus_pgdata:/var/lib/postgresql/data postgres:16-alpine
```

### 2. 启动后端（NestJS）

```bash
cd server
cp .env.example .env          # 填写 SUPABASE_URL、SUPABASE_ANON_KEY 等；不要提交 .env
npm install
npm run migration:run         # 初始建表（TypeORM InitSchema，synchronize: false）
# 全新本地库可直接执行 server/sql/schema.sql（已含 v0.9.0 全部表 / 约束 / RLS），或按顺序执行 v0.3–v0.9 增量 SQL（幂等，迁移前必须先备份）；本地联调 Supabase Auth 可运行 node scripts/mock-supabase-auth.mjs
npm run seed                  # 初始化 8 个分类、10 家示例店铺（8 上架 / 1 待审核 / 1 下架）；v0.6 起不再创建本地管理员
npm run start:dev             # 启动 http://localhost:3000/api
```

- 健康检查：`GET /health`（根路径，云平台探活）返回 `{ status: 'ok', service, version, time }`；`GET /api/health` 返回统一结构 `{ code, message, data }`
- Swagger UI：<http://localhost:3000/api/docs>（旧 `/docs` 会重定向到 `/api/docs`；右上角 Authorize 填登录返回的 `token` 即可调试管理接口），OpenAPI JSON：`/api/docs-json`；是否开放由 `SWAGGER_ENABLED` 控制，生产默认关闭
- 生产构建：`npm run build && npm run start:prod`（`synchronize` 固定为 `false`，使用迁移）
- 上传文件写入 `server/uploads/YYYYMM/`，通过 `http://localhost:3000/uploads/...` 访问；单张上限由 `MAX_FILE_SIZE` 配置，默认且最大 5MB
- 接口冒烟测试：`ADMIN_EMAIL=<管理员邮箱> ADMIN_PASSWORD=<管理员密码> npm run test:e2e`（v0.6 账号 / 提交 / 审核 / 收藏流程，要求后端运行在 3000 端口且管理员已在数据库配置为 admin/super_admin）；社区 / 投票 / 举报回归：`API_BASE=http://127.0.0.1:3000/api ADMIN_EMAIL=... ADMIN_PASSWORD=... python3 scripts/community-test.py`（65 项）；v0.7.0 交付验收：`python3 scripts/acceptance-v0_7_0.py`（35 项）；v0.8.0 交付验收：`python3 scripts/acceptance-v0_8_0.py`（39 项 / 40 检查）；**v0.9.0 交付验收（61 项：半星评分 / 评价 / 平台测评 / 评分审核与审计 / 自动榜单 / 榜单规则发布上下架 / 帖子置顶有效期 / 权限 / 现有数据 / RLS / 三端构建 / 红线 / `/health` / `/api/shops` / `/api/rankings`）**：`DB_HOST=127.0.0.1 DB_PORT=5432 DB_USER=postgres DB_PASSWORD=postgres DB_NAME=campus_food_v090_test API_BASE=http://127.0.0.1:3100 python3 scripts/acceptance-v0_9_0.py`；v0.9.0 RLS 专项：`DB_HOST=127.0.0.1 DB_PASSWORD=postgres python3 scripts/rls-v0_9_0-test.py`（43 项，自建临时库模拟 Supabase auth 角色，含评分举报 RLS）；v0.8.0 RLS 回归：`python3 scripts/rls-v0_8_0-test.py`（47 项）；v0.7 RLS 回归：`python3 scripts/rls-test.py`（79 项）；接口测试顺序与 curl 示例见 [`docs/api-testing.md`](docs/api-testing.md)
- CORS：生产环境仅放行 `CORS_ORIGIN` 白名单（兼容旧 `CORS_ORIGINS`；`CORS_ORIGIN` 优先），禁止 `*` 与 `localhost`；非生产环境额外放行 `localhost` / `127.0.0.1` 与局域网私有网段

### 3. 启动管理后台（Vue 3 + Element Plus）

```bash
cd admin
cp .env.example .env          # 留空则走 Vite 代理 /api、/uploads -> http://127.0.0.1:3000
npm install
npm run dev                   # http://localhost:5173
```

- 登录方式：Supabase Auth 邮箱 + 密码；管理员先在 Supabase 控制台创建账号，再由数据库配置角色：`UPDATE profiles SET role = 'super_admin' WHERE id = '<uuid>';`（不开放管理员注册；普通用户登录会提示无权限、退出并跳转用户端）；修改密码由 Supabase Auth 完成
- 页面：登录、数据概览（含待审核 / 已驳回数量、榜单统计、评价与投票统计、**社区 / 关注 / 商家统计**、最近新增店铺）、店铺审核（待审核 / 已驳回 Tab，**来源列、用户提交优先展示**、查看完整信息（含提交来源与脱敏设备）、通过、驳回原因必填、下架、重新提交、删除二次确认、按状态筛选）、店铺管理（分页 / 搜索 / 筛选、**来源列与来源筛选（用户提交 / 管理员）**、新增/编辑抽屉、封面上传、推荐菜、上下架、删除二次确认）、榜单管理（列表 / 新建 / 编辑 / 删除、发布 / 下线、添加与移除店铺、推荐理由、上移下移 / 拖拽排序、封面上传、发布前检查、状态筛选与标题搜索）、评价与投票（评价管理 / 投票统计）、社区管理（帖子管理 **含置顶 / 加精**、评论管理、举报管理）、**私信举报**（`/message-reports`，按私信目标查看举报并处理 / 驳回 / 删除违规私信）、**商家认领**（`/shop-claims`，待审核 / 已认证商家 / 已驳回 / 已解除 / 全部，通过 / 驳回 / 解除与详情抽屉）、**关注关系**（`/follows`，只读查看与搜索）、分类管理、数据与备份（JSON 导出 / 导入）、管理员信息（账号资料、角色、切换到用户端、修改密码、退出登录）、修改密码、退出登录
- 店铺编辑提示：已上架店铺保存前提示「修改后需重新审核」，保存后回到 `pending` 并从公开接口隐藏
- 生产构建：`npm run build`（产物 `admin/dist/`，`base: './'`；部署时用 `VITE_API_BASE_URL` 指向后端地址，必须以线上地址重新构建）

### 4. 用户端 H5

接口地址由环境变量 `VITE_API_BASE_URL` 配置（**不再硬编码 localhost**）：

| 文件                                                          | 何时生效                              | 说明                                                          |
| ----------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------- |
| `app/.env.development`（由 `.env.development.example` 复制，不入库） | `npm run dev:h5` / HBuilderX 真机运行 | 开发环境，填**电脑局域网 IP**，如 `http://192.168.1.100:3000/api`        |
| `app/.env.production`                                       | `npm run build:h5` / 云打包发行        | 正式环境，**必须 HTTPS**；当前为 `https://campus-food-map-api-production.up.railway.app/api` |
| `app/.env.local`（自行创建，不入库）                                  | 当前机器所有模式                          | 覆盖上述值，适合临时切换接口地址；生产构建前不要保留局域网 HTTP 地址                       |



```bash
cd app
cp .env.development.example .env.development   # 修改为本机实际局域网 IP（后端电脑 IP）；或复制 .env.example 为 .env.local
npm install
npm run dev:h5                # http://localhost:5174（已监听 0.0.0.0，局域网可访问）
npm run build:h5              # 产物 app/dist/build/h5/
```

- 接口地址优先级：**设置页保存的地址** > `VITE_API_BASE_URL` > 未配置（直接回退缓存 / 示例数据）
- 启动时通过 `uni.request` 拉取全部已上架店铺（100 条/页自动翻页）并写入缓存（`campus_food_shops` + `campus_food_meta`）；请求失败读取缓存并显示「离线缓存」，无缓存回退内置示例数据
- 详情页按 `id` 请求 `GET /api/shops/:id`（携带 `deviceId` 获取 `hasVotedToday`），失败回退缓存；收藏独立存 `campus_food_favorites`（仅本地）
- 榜单：v0.7.0 起首页不再展示「最新榜单」横向栏；「全部榜单」页 `pages/rankings/index` 展示所有已发布榜单并提供「全部榜单 / 最新榜单」Tab（下拉刷新、上拉加载、失败读 `campus_food_rankings` 缓存、无缓存空态）；榜单详情 `pages/rankings/detail?id=`（榜单信息 + 已上架店铺条目、推荐理由、点击店铺进详情、失败读缓存、无缓存空态）
- 社区与投票：新增 `pages/community/index|detail|create|my-posts` 与 `pages/votes/index|detail`；v0.8.0 社区首页新增分类 Tab（全部 / 美食 / 探店 / 求助）与「关注」内容流，帖子支持图片（最多 9 张）、置顶 / 加精标识、作者主页跳转与私信入口
- **私信 / 关注 / 通知 / 商家认领（v0.8.0）**：`pages/messages/index`（会话列表、对方昵称 / 最后消息 / 时间 / 未读数）、`pages/messages/chat`（历史消息、文本发送、自动标已读、长按举报）、`pages/notifications/index`（站内通知、全部已读、跳转关联内容）、`pages/user/profile`（公开个人主页：关注 / 粉丝 / 帖子数、关注取关、私信、帖子列表）、`pages/user/follows`（关注 / 粉丝列表）、`pages/shop-claims/index`（选择已上架店铺提交认领、我的申请与状态）、`pages/shop-claims/manage`（已认证商家维护店铺基础信息）；个人中心新增我的主页 / 我的私信 / 站内通知 / 商家认领入口；店铺详情显示「已认证商家」标识与申请认领入口
- **评分与平台测评（v0.9.0，店铺详情页内嵌）**：学生评分汇总（平均分 / 评分人数 / 半星级分布 / 当前用户评分）、半星选择（点击星星左 / 右半边选择 0.5 / 整星）、文字评价（最多 1000 字）、提交 / 保存修改 / 删除自己的评分与评价、平台测评展示（分数 / 说明 / 管理员测评列表）；游客可查看全部评分、评价与平台测评，提交 / 修改需登录；不再提交 `rating / ranking / author_name` 字段
- 人气投票（店铺详情页内嵌，v0.7.0 起需登录）：今日 / 累计票数、投票 / 取消今日投票、本机今日投票 `campus_food_my_votes`
- 榜单（v0.9.0）：全部榜单与详情展示自动计算的 `rank` / `score` 与公开计算规则说明；高分榜只统计有效学生评分，编辑推荐榜按平台测评排序；前端仅展示后端返回的排名
- 设置页：账号登录状态 / 个人中心 / 退出登录、刷新线上数据、设置接口地址、导出收藏 JSON、导入 JSON（文件 / 粘贴 / 剪贴板）、清除店铺缓存、查看版本 `v0.9.0`
- 规则细节见 `docs/api.md` 第五节

### 5. Android 真机调试与云打包（HBuilderX）

`app/` 是 UniApp CLI 工程（源码在 `app/src/`），HBuilderX 支持直接导入整个 `app/` 目录进行真机运行与云打包。APK 必须通过 HBuilderX 生成，本仓库不再包含自建 WebView 壳 APK。

**真机调试**

1. 手机开启「开发者选项 → USB 调试」，USB 连接电脑（或同一 Wi-Fi），与后端电脑处于同一局域网
2. HBuilderX → 文件 → 导入 → 从本地目录导入 → 选择 `campus-food-map/app`（整个目录，不是 `src`）
3. 打开 `app/src/manifest.json` → 基础配置 → 查看 AppID（当前已配置真实 AppID `__UNI__EE3DA10`；更换 DCloud 账号时需重新获取）
4. 确认 `app/.env.development`（由 `.env.development.example` 复制）的 `VITE_API_BASE_URL` 为 `http://<电脑局域网IP>:3000/api`；手机浏览器访问 `http://<电脑IP>:3000/api/health` 应返回 `{"code":0,"message":"ok","data":{"status":"ok",...}}`
5. HBuilderX → 运行 → 运行到手机或模拟器 → 选择 Android 设备（运行到 Android App 基座），首次会自动安装调试基座
6. 真机页面为原生 UniApp 页面，首页为 `pages/index/index`；数据由 `uni.request` 请求 NestJS API，成功后显示 8 家线上店铺

**Android 云打包（云端证书）**

> DCloud 公用测试证书已下线，v0.3.0 起改用**云端证书**（`androidpacktype 3`）；DCloud 账号需完成手机号验证。详见 `docs/deploy-free.md` 第十一 / 十二节与 `docs/deploy-status-v0.4.0.md`。

1. 修改 `app/.env.production`：线上包填线上 HTTPS 地址（当前为 `https://campus-food-map-api-production.up.railway.app/api`）；生产构建会强制校验 HTTPS，`localhost` / `127.0.0.1` 与局域网 HTTP 地址会被拦截
2. `manifest.json` 确认版本（当前 `versionName v0.9.0` / `versionCode 900`）、图标与启动页；权限仅保留 `INTERNET`，`usesCleartextTraffic: false`（正式测试包仅允许 HTTPS）
3. HBuilderX → 发行 → 原生 App-云打包 → 勾选 Android → 证书选择「云端证书」→ 打包（或 CLI：`cli pack --project ... --platform android --android.packagename com.campus.foodmap --android.androidpacktype 3 --ignoreWarnings true`）
4. 下载生成的 APK（可命名为 `campus-food-map-v0.9.0.apk`），仅用于测试分发；正式发布请使用自有证书并重新打包
5. 详细步骤、环境变量说明与常见问题见 `docs/deploy.md`；免费线上部署见 `docs/deploy-free.md`；v0.9.0 交付、测试与部署说明见 [`docs/deploy-status-v0.9.0.md`](docs/deploy-status-v0.9.0.md)；榜单规则见 [`docs/ranking.md`](docs/ranking.md)

> 说明：`npm run build:app` 只生成 App 离线打包资源（`app/dist/build/app/`，用于离线打包或 CI），本身不会产出 APK；生成可安装 APK 需 HBuilderX 云打包或离线 SDK 打包。

## 默认账号与安全

| 端 | 账号 | 密码 | 说明 |
| --- | --- | --- | --- |
| 用户端 / 管理后台 / Swagger | Supabase Auth 邮箱账号 | 由用户注册时设置（Supabase Auth 保存哈希） | 普通用户通过注册页创建，角色固定 `user`；管理员不开放注册，需在数据库执行 `UPDATE profiles SET role = 'admin' WHERE id = '<auth user uuid>'` 单独授权 |

- 密码与会话由 Supabase Auth 管理，后端不保存密码；环境变量需配置 `SUPABASE_URL`、`SUPABASE_ANON_KEY`，旧版 HS256 项目再配置 `SUPABASE_JWT_SECRET`（JWKS 非对称签名项目自动拉取公钥）
- 后端校验 Supabase JWT（HS256 或 JWKS RS256/ES256/EdDSA，校验 `aud` 与过期时间）并按 `profiles.role` 判断管理员角色；`RolesGuard` 对所有 `/admin/**` 与管理上传接口要求 `admin / super_admin`
- 全局守卫链：限流（120 次/分钟，注册/登录 10 次/分钟）→ Supabase JWT 鉴权（`@Public()` 白名单，方法级 `@RequireAuth()` 可覆盖类级公开）→ 角色校验（删除分类仅 `super_admin`）
- 公开接口：`GET /api/health`、`GET /api/categories`、`GET /api/shops`、`GET /api/shops/:id`、`GET /api/rankings`、`GET /api/rankings/:id`、`GET /api/shops/:id/reviews`、`GET /api/posts`（支持 `category / sort / feed`，`feed=following` 需登录）、`GET /api/posts/:id`、`GET /api/posts/:id/comments`、`GET /api/votes`、`GET /api/votes/:id`、`GET /api/users/:id`、`GET /api/users/:id/following|followers|posts`、`POST /api/upload/public`、`POST /api/auth/register|login|refresh`（店铺类接口仅对 `published` 且分类 `active` 的店铺开放，否则 404；评价 / 帖子 / 评论 / 投票只返回正常公开状态；`pending / rejected / offline` 店铺公开接口不可见）
- 需登录接口：`POST /api/shops`（用户上传店铺，固定 `pending`）、`PATCH /api/shops/:id`（已认证商家维护基础信息）、`GET /api/shops/my-submissions`、`/api/favorites/**`、`POST/DELETE /api/shops/:id/vote`、`POST /api/shops/:id/reviews`、`/api/posts` 写入 / 点赞 / 评论 / 举报（举报支持 `post / comment / message`）、`/api/votes` 创建与投票、`/api/comments/:id` 删除、`GET/POST /api/conversations`、`GET/POST /api/conversations/:id/messages`、`PATCH /api/messages/:id/read`、`POST/DELETE /api/users/:id/follow`、`GET /api/notifications` 与 `PATCH /api/notifications/:id/read` / `read-all`、`POST /api/shop-claims`、`GET /api/shop-claims/mine`、`/api/auth/logout|profile|change-password`
- 管理接口：`/api/admin/*`（店铺审核 `approve / reject / offline / resubmit`、来源筛选、榜单管理、评价管理、投票统计、分类管理、数据备份、帖子置顶 `/api/admin/posts/:id/pin` 与加精 `/feature`、私信举报处理、`GET /api/admin/shop-claims` 与 `PATCH /api/admin/shop-claims/:id/approve|reject|revoke`、`GET /api/admin/follows`、`DELETE /api/admin/messages/:id`、`GET /api/admin/dashboard`）、`/api/upload`；缺失或失效 Token 返回 401，普通用户返回 403
- 审核状态流转：新增固定 `pending` → `approve` 通过（`published`，写 `shop_reviews status=approved`）/ `reject` 驳回（`rejected`，原因必填，写 `shop_reviews status=rejected`）/ `offline` 下架；`published` 或 `rejected` 编辑后回到 `pending`；`rejected` / `offline` 可 `resubmit` 重新提交；榜单只能添加 `published` 店铺
- 评价与投票规则：`deviceId` 需匹配 `^[A-Za-z0-9_-]{8,64}$`；同一设备对同一店铺每个 Asia/Shanghai 自然日限 1 条评价、1 票（重复 400，并发投票由唯一约束兜底）；取消投票仅删今日记录；公开接口不返回 `deviceId / status`，管理端 `deviceId` 脱敏；删除店铺级联删除其评价、投票与审核记录
- RLS：Supabase `anon / authenticated` 仅按最小权限访问（游客只读 published 内容；登录用户仅能写自己的 pending 店铺、收藏与昵称头像；管理员由 `public.is_admin()` 授权）；后端连接使用 postgres 角色并同步执行服务层权限校验
- 图片上传三重校验：MIME + 扩展名 + 文件魔数（JPEG / PNG / WEBP），单文件 ≤ 5MB
- 完整接口清单与错误码见 `docs/api.md`，表结构与 RLS 配置见 `docs/database.md`

## 用户端功能（v0.8）

- 店铺目录：搜索（店名 / 位置 / 推荐菜 / 标签）、分类筛选（**分类栏横向滑动**，选中项独立胶囊背景，切换后自动滚动到可视区域，「共 X 家」随筛选联动）、综合 / 评分 / 人均价格排序；只显示已上架（`published`）店铺
- 账号与个人中心：`pages/login/index`（登录优先入口，邮箱密码登录 / 注册 / 游客登录，支持 redirect 回跳与登录后续做原操作）、`pages/register/index`（邮箱密码注册，密码 8–64 位含字母与数字；昵称选填，未填默认使用邮箱前缀）、`pages/profile/index`（个人资料、修改昵称、我的帖子 / 我的提交 / 我的收藏 / 上传店铺 / 退出登录）、`pages/my-submissions/index`（按账号展示提交与审核记录）；`cf-nav` 新增「我的」入口，设置页新增账号区块；游客仍可浏览店铺、全部榜单、帖子与评论
- 上传店铺：`pages/submit-shop/index` 必须登录（首页点击未登录时弹窗提示登录并可跳转登录页），表单字段不变；提交后提示「提交成功，等待审核」并进入 `pending`，页面内「我的提交」展示审核状态、驳回原因与审核记录；接口失败回退本地缓存
- 校园榜单：v0.7.0 起首页不再展示榜单横向栏，榜单统一在「全部榜单」页查看（「全部榜单 / 最新榜单」Tab、下拉刷新、上拉加载、离线缓存、空态）；榜单详情（封面、简介、入选店铺按顺序展示名称 / 分类 / 位置 / 价格 / 评分 / 推荐理由，点击进入店铺详情）
- 店铺详情：推荐菜（含价格）、简介、标签、档案、收藏、**人气投票**（今日 / 累计票数、投票与取消今日投票）、**同学评价**（平均分与总数、5 星 + 昵称 + 300 字内容提交、分页加载更多、店家回复、空态与失败重试、离线缓存）
- 收藏：本地 `campus_food_favorites` 缓存保留；登录后自动与云端 `favorites` 同步（首次登录将本地收藏并入云端，之后以云端为准），收藏页显示同步状态，离线仍可读取本地缓存；`toggleFavoriteSynced` 先更新本地再同步云端，失败标记 dirty 待联网重试
- 「今天吃什么」随机推荐：仅从当前筛选结果中抽取
- JSON 导入导出：导出收藏 `campus-food-favorites-YYYYMMDD.json`；导入合并到本地缓存（重复 id 覆盖）
- 顶部状态提示：线上数据 / 本地导入 / 离线缓存 / 内置示例
- 用户端不提供编辑 / 删除已有店铺，店铺维护与审核、榜单维护、评价与投票管理统一在管理后台完成；用户上传店铺经登录账号提交并进入待审核，禁止使用 `<web-view>`，正式环境仅使用 HTTPS

## 视觉与交互

用户端与管理后台延续**暖调杂志编辑风**，交互遵循 Ant Design 规范（间距 4n、控件高度 32/40/52、点击热区 ≥ 40px、二次确认与空状态语义）。

| 用途            | 色值                                            | 说明                   |
| ------------- | --------------------------------------------- | -------------------- |
| 画布 / 次级面 / 卡片 | `#F6F1E7` / `#EFE7D8` / `#FFFDF8`             | 暖纸白、米色外层边框底、卡片主面     |
| 文字层级          | `#2A2420` / `#5C5148` / `#8A7D70` / `#B6A999` | 深自然暗色墨色（禁用纯黑 `#000`） |
| 主色 1 陶土红      | `#B5462C`（悬停 `#9C3A23`、按下 `#85311E`）          | 主行动按钮、强调数据           |
| 主色 2 橄榄绿      | `#5F6B3A`                                     | 分类标签、收藏态、成功语义        |
| 语义色           | 危险 `#8E2A20`、琥珀 `#B07B22`                     | 删除类操作、评分等数据强调        |

- 排版：中文标题 Noto Serif SC，正文 Plus Jakarta Sans + Noto Sans SC（`@fontsource` 本地打包，不依赖外网 CDN）；价格、评分、时间、计数统一 `tabular-nums`
- 导航：顶部居中悬浮毛玻璃胶囊（Fluid Island）；手机端汉堡变形为 `X` 并展开全屏毛玻璃菜单；桌面端胶囊内联链接
- 卡片与面板：双层嵌套边框（外层浅底细描边大圆角 + 内层同心圆角 + 柔和阴影）；按钮为内嵌圆形图标底托的药丸按钮
- 图标：统一 24 网格、1.5px 描边的线性 SVG，不使用 Emoji
- 管理后台通过 CSS 变量覆写 Element Plus 主题色（`admin/src/styles/tokens.css`）

## 目录

```text
app/                   UniApp 用户端（原生页面；.env.production / .env.example / .env.development.example；public/_redirects）
admin/                 Vue 3 + Element Plus 管理后台（源码 admin/src/，public/_redirects，构建 admin/dist/）
server/                NestJS 后端（src/、迁移、种子、data/ 示例数据、上传目录、scripts/smoke-test.py / community-test.py / acceptance-v0_7_0.py / acceptance-v0_8_0.py / rls-test.py / rls-v0_8_0-test.py / backup-db.sh）
data/sample-shops.json 后端种子示例数据（用户端内置副本在 app/src/data/sample-shops.json）
docs/                  PRD、目录结构、数据库、接口、部署打包、测试与预览截图
docker-compose.yml     本地 PostgreSQL 16
```

## 文档索引

| 文档                          | 说明                                                                                 |
| --------------------------- | ---------------------------------------------------------------------------------- |
| `docs/PRD.md`               | 产品需求要点（v0.1 → v0.2）                                                                |
| `docs/project-structure.md` | 实际项目目录与各端职责                                                                        |
| `docs/database.md`          | PostgreSQL 表结构、索引、触发器与种子数据说明                                                       |
| `docs/api.md`               | REST 接口清单、响应规范、鉴权与用户端访问策略                                                          |
| `docs/deploy.md`            | 本地全栈运行、环境变量、H5 部署、真机调试与 HBuilderX 云打包手册                                            |
| `docs/deploy-free.md`       | 免费云部署参考：GitHub + Supabase + Render + Cloudflare Pages、环境变量、CORS、`_redirects` 与部署检查清单（当前线上实际使用 Railway） |
| `docs/deploy-status-v0.2.0-test.md` | 部署与打包执行记录：线上地址、Railway 部署、20 项线上测试结果、未完成项与 APK 阻塞 |
| `docs/deploy-status-v0.3.0.md` | v0.3.0 升级部署记录：迁移 SQL、线上接口 / 管理后台 / H5 测试结果与 APK 云打包结果 |
| `docs/deploy-status-v0.4.0.md` | v0.4.0 升级部署记录：评价与投票迁移 SQL、线上接口 / 管理后台 / H5 测试结果与 APK 云打包结果 |
| `docs/deploy-status-v0.5.0.md` | v0.5.0 升级部署记录：用户上传店铺迁移 SQL、分类栏修复、线上接口 / 管理后台 / H5 测试结果与 APK 云打包结果 |
| `docs/deploy-status-v0.6.0.md` | v0.6.0 云端账号系统交付记录：Supabase Auth 迁移 SQL、RLS、新增接口、三端构建与测试结果 |
| `docs/deploy-status-v0.7.0.md` | v0.7.0 交付与部署说明：更名、发帖昵称、管理员信息页、社区 / 投票迁移、测试与部署顺序 |
| `docs/deploy-status-v0.8.0.md` | v0.8.0 交付与部署说明：私信 / 关注 / 通知 / 商家认领、迁移备份、RLS、测试、构建与部署 / APK 说明 |
| `docs/ranking.md` | v0.9.0 榜单规则：高分榜 / 人气榜 / 好评榜 / 编辑推荐榜计算方式、准入、公开计算规则与管理员禁止事项 |
| `docs/deploy-status-v0.9.0.md` | v0.9.0 交付与部署说明：评分 / 平台测评 / 自动榜单 / 帖子置顶有效期、迁移备份、RLS、测试、构建、部署与 APK 说明 |
| `docs/testing.md`           | 测试用例、验收清单与测试记录模板                                                                   |
| `docs/previews/`            | 用户端与管理后台设计预览截图                                                                     |
| `docs/CHANGELOG.md`         | 版本更新说明                                                                             |
| `docs/migrate-to-trae.md`   | 迁移到 Trae 操作手册（AGENTS.md / `.trae/rules/`、本地环境、启动与验收清单）                            |
