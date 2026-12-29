---
alwaysApply: true
---

# 校园食集（Campus Eats） · 项目通用规范（Trae 常驻）

> 完整总纲见根目录 `AGENTS.md`（项目介绍、技术栈、启动命令、状态机、文档同步）。本文件只保留每次对话都必须遵守的硬约束，避免与会话上下文冲突时遗漏。

## 沟通与工作方式

- 所有回答使用中文；代码注释、错误提示、界面文案使用中文。
- 改动前先阅读相关源码与文档，不猜测接口、字段或状态语义；不确定时先在代码中确认。
- 只做需求范围内的改动；不新增无关功能、不重构未涉及代码、不引入新的依赖或工具。
- 修改完成后执行与改动相关的构建 / 冒烟验证，并检查 `git status` 是否混入禁止提交的文件。

## 接口响应与数据

- 成功响应统一 `{ "code": 0, "message": "ok", "data": ... }`；失败为 `{ "code": <HTTP 状态码>, "message": "<中文说明>", "data": null }`。
- 分页响应统一 `{ list, total, page, pageSize, totalPages }`；`pageSize` 上限 100。
- 公开接口只返回 `status='published'` 且分类 `status='active'` 的店铺；榜单公开接口只返回 `published` 榜单且只含 `published` 店铺；评价 / 帖子 / 评论 / 投票公开接口只返回 `published` 正常内容（评论还要求所属帖子正常）。
- 游客可浏览店铺、全部榜单、社区帖子与评论；评论、收藏、投票、发帖、点赞、举报、上传店铺、我的收藏、我的帖子必须登录；前端跳转登录不能替代后端鉴权，普通用户不能调用管理接口。
- v0.7.0 旧店铺人气投票表 `votes` 重命名为 `shop_votes`，新 `votes / vote_options / vote_records` 为帖子投票；`post_likes (user_id, post_id)`、`vote_records (user_id, vote_id)` 唯一；帖子和评论默认 `published`，举报由管理员处理。
- v0.7.0 发帖昵称：帖子 / 评论 `author_id` 与 `author_name` 由后端按当前登录用户与 `profiles.nickname` 生成；前端传入 `author_name / authorName` 一律忽略，`authorId / userId` 等字段被白名单拒绝；禁止伪造作者；发帖页不得提供昵称输入框，无昵称时提示先到个人资料完善；管理后台作者昵称来自账号资料。
- v0.8.0 社交与商家：私信 / 关注 / 取消关注 / 商家认领必须登录；普通用户只能访问自己的会话 / 消息 / 关注关系 / 认领申请 / 通知；`sender_id / follower_id / applicant_id` 由后端按登录用户生成，忽略前端传入；禁止向自己发私信 / 关注自己；一个会话最多 2 人；每店仅一个 `approved` 认领；商家仅可维护已认领店铺基础信息（不可改 `status / categoryId`），不可访问管理后台；管理员仅可在举报处理中查看被举报私信；违规私信走举报流程；第一版不做私信语音 / 视频 / 文件传输与关注审核。
- v0.9.0 关闭匿名 / 评分 / 平台测评 / 自动榜单 / 帖子管理 / 后台用户管理：帖子、评论、评价、评分统一显示 `profiles.nickname`（未设置显示「未设置昵称」），不显示匿名用户 / 匿名同学，不提供匿名发布；昵称由后端按登录账号写入，前端 `author_name / author_id` 忽略 / 白名单拒绝；未设置昵称时先引导完善资料；不公开手机号 / 邮箱；游客可查看店铺、评分、评价、平台测评与公开榜单，但不能发帖 / 评论 / 评分 / 投票 / 关注 / 发私信；评分 / 修改 / 删除评分必须登录且仅能操作本人记录；无有效评分时 `averageScore / averageRating / user_rating` 返回 `null`、人数 0，前端显示「暂无评分」，不得显示 `0.0` 或使用默认 / 模拟评分 / 平台测评代替，评分人数 0 不显示星级分布与评价内容，无有效评分店铺不进入高分榜；前端评分只接受 `score / review`，`rating / ranking / author_name` 被 DTO 白名单拒绝；`shop_ratings (shop_id, user_id)` 与 `admin_shop_ratings (shop_id, admin_id)` 唯一且分开存储；管理员不能修改用户评分分值，仅可隐藏 / 删除 / 恢复（必填原因并写 `shop_rating_audit`，后台删除二次确认），隐藏 / 删除 / 恢复后实时重算平均分 / 人数 / 分布；`user_admin_status.rating_allowed` 与 `profiles.can_rate=false` 限制评分权限；自动榜单由后端按 `rule_config` 实时计算 `rank / score`，评分人数不足或无有效评分不进高分榜，禁止新建手工榜与手动指定第一名，平台测评计入高分榜必须公开 `calculation_note`，公开榜单只含 `published` 店铺；帖子置顶支持有效期并自动过期，隐藏 / 删除自动取消置顶，置顶 / 加精仅管理员可操作并写 `admin_operation_logs`；后台用户管理必须校验管理员（未登录 401、普通用户 403），列表 / 详情 / 内容 / 举报 / 审计字段不包含手机号、邮箱、密码、登录凭证与私信正文，不能导出用户敏感数据或改用户密码；禁言 / 封禁 / 评分权限 / 封禁登录在服务层、JWT 守卫与 RLS 多层校验，管理操作原因必填；管理员角色只能数据库配置（`trg_profiles_role_guard`），前端不能提交 `role / status`；榜单规则以 `docs/ranking.md` 为准，既有 `shop_reviews` 审核记录表不覆盖，v0.9 文字评价存于 `shop_ratings.review`。
- 项目更名为「校园食集（Campus Eats）」；管理后台包含店铺审核、店铺管理、榜单管理、帖子（含置顶 / 加精）/ 评论 / 举报 / 私信举报管理、商家认领审核与已认证商家管理（解除认领）、关注关系查看、分类管理、管理员信息、退出登录，并支持切换到用户端；普通用户不得进入管理后台。
- 公开接口不得返回 `password_hash`、`JWT_SECRET`、内部堆栈、SQL、文件路径；不得返回评价 / 投票的 `deviceId` / `status`，不得返回店铺 `submitterDeviceId`；管理端设备标识必须脱敏（首 4 + `****` + 末 4，长度 ≤ 8 显示 `****`）。
- 新增店铺（管理端 / 用户端）固定 `pending`；用户提交需登录（Supabase JWT），固定 `source=user`、`submitted_by=当前用户`；驳回必须填写 `reviewNote` 并写入 `shop_reviews`；已上架 / 已驳回店铺编辑后回到 `pending`；`offline` 需先 `resubmit` 再 `approve`。
- 用户与管理员统一使用 Supabase Auth（方案 A）；管理员不开放注册，角色仅由 `profiles.role` 配置；`/admin/**` 与管理上传接口必须校验 `admin / super_admin`；用户只能查看自己的提交、管理自己的收藏；前端隐藏按钮不替代后端校验。
- 用户端接口地址优先级：设置页保存地址 > `VITE_API_BASE_URL` > 未配置（回退缓存 / 示例）；接口失败必须读取缓存或回退示例数据，不能白屏。

## 安全红线

- 禁止提交 `.env`、`.env.local`、`app/.env.development`、真实 `DATABASE_URL`、`JWT_SECRET`、管理员密码、Supabase `service_role` key 或任何私有 token。
- 禁止提交 `node_modules/`、`dist/`、`build/`、`unpackage/`、`uploads/`、`release/`、`*.log`。
- 禁止硬编码接口地址、密钥、默认管理员密码；禁止把 `127.0.0.1`、`localhost`、`41485` 作为正式接口地址；正式环境必须 HTTPS。
- 禁止在用户端引入 `<web-view>` 或恢复 WebView 壳工程；v0.7.0 起登录页 `pages/login/index` 为 `pages.json` 第一个页面（保留登录 / 注册 / 游客登录，已登录自动进入首页 `pages/index/index`）。
- 禁止把 TypeORM `synchronize` 改为 `true`；禁止去掉 DTO 白名单校验、限流、JWT 鉴权或设备每日限次规则。
- 图片上传保持 MIME + 扩展名 + 魔数三重校验，单张不超过 5MB；公开上传按 IP 限流。

## 文档与提交

- 新增 / 修改接口必须同步 `docs/api.md`；新增 / 修改表结构必须同步 `docs/database.md`、`server/sql/schema.sql` 并新增 `server/sql/migrations/` 增量 SQL（单事务、可重复执行）；功能 / 页面变化同步 `README.md`；版本发布按 `AGENTS.md` 第五节同步版本号与 `docs/CHANGELOG.md`、`docs/deploy-status-vX_Y_Z.md`。
- 提交信息使用中文 Conventional Commits 前缀（`feat:` / `fix:` / `docs:` / `chore:` / `refactor:` / `test:`），具体格式见 `.trae/rules/git-message.md`。
- 提交前确认暂存区不含 `.env`、`node_modules`、`dist`、`unpackage`、`uploads`、`release`；若误暂存 `.env`，立即 `git restore --staged <file>` 并确认内容未推送到远程。
