---
alwaysApply: false
globs: server/**/*
---

# 后端规则 · NestJS + TypeORM + PostgreSQL

> 适用于 `server/` 目录；通用硬约束与项目总纲见根目录 `AGENTS.md` 与 `.trae/rules/project_rules.md`。

## 目录与模块组织

- 领域模块放在 `server/src/<domain>/`：`*.module.ts`、`*.controller.ts`（公开接口）、`admin-*.controller.ts`（管理接口）、`*.service.ts`、`dto/`、`entities/`。
- 新模块必须在 `app.module.ts` 注册；全局 Guard / Interceptor / Filter 已统一注册，不要重复挂载。
- 公开控制器加 `@Public()`（类级公开时，单个需登录接口用 `@RequireAuth()` 覆盖）；管理控制器不写 `@Public()`，使用 `@ApiBearerAuth()`、`@Roles('admin', 'super_admin')` 与 `@Controller('admin/...')`，依赖全局 Supabase JWT 守卫。当前登录用户 / 管理员用 `@CurrentUser()`；需要角色限制时用 `@Roles(...)`。
- 控制器只做参数绑定与调用 Service，不写业务逻辑、不直接操作 Repository。

## DTO 与校验

- 入参一律使用 `class-validator` + `class-transformer` DTO，错误提示写中文；字符串字段按需 `@Transform` 去首尾空格，空字符串转 `undefined` 便于 `@IsOptional()`。
- 为 DTO 补充 Swagger 装饰器（`@ApiProperty` / `@ApiPropertyOptional`）与 `@ApiOperation` 说明；枚举/上限/正则必须与 Service 规则一致。
- 全局 `ValidationPipe` 已开启 `whitelist: true`、`forbidNonWhitelisted: true`、`transform: true`、`stopAtFirstError: true`：**不要关闭白名单**。公开提交店铺 DTO 不得包含 `status` / `rating` / `source` / `reviewNote` 等内部字段，多余字段应直接 400。
- 分页参数统一：`page` 默认 1 且 ≥1，`pageSize` 默认 10、范围 1–100（部分公开列表可更小上限，按已有实现）；返回 `{ list, total, page, pageSize, totalPages }`。
- 排序字段只接受白名单枚举（如 `default / rating / price`），方向只接受 `asc / desc`；禁止把用户输入直接拼进 SQL 或 `orderBy`。

## 响应与异常

- 控制器直接返回业务数据，由全局 `TransformInterceptor` 包装为 `{ code: 0, message: 'ok', data }`；**不要手动返回 `{ code, message, data }` 或直接操作 `res.json()`**（进度流/重定向除外）。
- 业务失败抛出 Nest 异常（`BadRequestException` / `NotFoundException` / `ConflictException` / `ForbiddenException` / `HttpException(..., 429)` 等），由 `HttpExceptionFilter` 统一转换；`message` 使用可直接展示的中文。
- 不返回也不记录 `password_hash`、JWT 密钥、完整设备标识、内部堆栈、SQL 或文件路径；管理端设备标识统一脱敏（首 4 + `****` + 末 4，长度 ≤ 8 显示 `****`）。
- 错误码沿用现有约定：400 参数/业务状态、401 未登录或 Token 失效、403 角色不足、404 不存在或公开资源不可见、409 唯一约束/关联冲突、413 上传超限、429 限流。

## 数据访问与事务

- 使用 TypeORM Repository 或 QueryBuilder；所有外部输入走参数绑定（`:param`），模糊搜索使用 `ILIKE :kw` 配合参数 `%...%`。
- `numeric` 字段使用 `numericTransformer` 转 number；`shops.tags` 为 `text[]`；时间字段为 `timestamptz`。
- 多表写入、整体替换子表、删除级联清理（如删除店铺清理 `ranking_items`、编辑店铺替换 `dishes`）必须使用 `dataSource.transaction(async (manager) => ...)`。
- 删除店铺依赖数据库外键级联清理 `dishes / reviews / votes / ranking_items`，同时在事务内显式删除 `ranking_items`，不要绕过外键约束。
- 新增店铺固定 `status = 'pending'`；`published / rejected` 编辑后回落 `pending` 并清空 `reviewNote / reviewedAt / reviewedBy`；`reject` 必须校验 `reviewNote` 去空格后非空；`offline` 幂等；`resubmit` 对 `pending` 幂等、对 `published` 返回 400。
- 公开查询必须强制 `status = 'published'` 且关联分类 `status = 'active'`；公开详情不满足时抛 404「店铺不存在或已下架」。榜单公开查询只返回 `published`，详情只含已上架且分类启用店铺。用户提交需登录，提交固定 `pending / source=user / submitted_by=当前用户`；「我的提交」按 `submitted_by` 过滤；收藏按 `user_id` 隔离；审核通过 / 驳回事务内写入 `shop_reviews`。
- 数据库唯一约束冲突（PostgreSQL 错误码 `23505`）应转为 400 / 409 的中文业务提示，不能返回 500 或原始数据库报错。

## 配置、安全与上传

- 通过 `ConfigService` 读取环境变量；不写死密钥、密码、接口地址或数据库连接。生产环境强制校验 `SUPABASE_URL`（HTTPS 且非回环地址）与 `SUPABASE_ANON_KEY`；Supabase JWT 校验支持旧版 HS256 `SUPABASE_JWT_SECRET` 与新版 JWKS 非对称公钥；`DB_PASSWORD` 缺失且未提供 `DATABASE_URL` 时启动失败。
- 生产 CORS 只放行 `CORS_ORIGIN`（兼容回退 `CORS_ORIGINS`），忽略 `*` 与 `localhost` / `127.0.0.1`；不要在代码中放宽为任意来源。
- 新增公开写接口（提交店铺、上传、评价、投票）必须有限流 / 防刷：全局 Throttler 之外，按既有内存滑动窗口模式实现（店铺提交：设备 10 分钟 5 次；公开上传：IP 10 分钟 10 张；评价 / 投票：同设备同店每个 Asia/Shanghai 自然日 1 次），超出返回 429 或 400，并记录脱敏日志。
- 评价 / 投票的 `deviceId` 校验 `^[A-Za-z0-9_-]{8,64}$`；公开接口不返回 `deviceId / status`；取消投票只删除今日记录，未投返回 404。
- 上传保持 MIME + 扩展名 + 文件魔数三重校验，仅 JPEG / PNG / WEBP，单张上限 5MB（`MAX_FILE_SIZE` 只能调小）；文件名为 `YYYYMM/<uuid>.<ext>`；生产 `PUBLIC_BASE_URL` 必须 HTTPS 且禁止回环地址。
- v0.6 起用户与管理员统一使用 Supabase Auth 邮箱密码（后端代理 `/api/auth/*`，密码与会话由 Supabase 管理）；管理员角色仅由数据库 `profiles.role` 配置，不开放管理员注册；源码与 SQL 中不得写入可用密码或密钥。
- v0.7 社区 / 投票：`posts / post_comments / votes` 公开查询只返回 `published`（评论还需所属帖子 `published`）；发帖 / 编辑 / 删除、评论、点赞、投票、举报、店铺评价提交与店铺人气投票均需登录；普通用户仅可编辑 / 删除自己的帖子与评论（管理员可下架违规内容并处理举报）；`vote_records(user_id, vote_id)` 与 `post_likes(user_id, post_id)` 唯一；旧 `votes` 已重命名为 `shop_votes`，不要把旧店铺投票逻辑写回新 `votes` 表。
- v0.7 发帖昵称：`posts / post_comments` 写入 `author_id = user_id`，`author_name` 由后端读取 `profiles.nickname` 生成；不得信任前端 `author_name / authorName / authorId / userId`；账号无昵称时发帖 / 评论抛 400 提示先完善个人资料；帖子 / 评论响应返回 `authorId / authorName`（保留兼容 `userId` 与 `author`），显示优先取 `profiles.nickname` 当前值；管理端作者昵称来自账号资料。

## 数据库迁移与文档

- `synchronize` 固定为 `false`，禁止改为 `true`。
- 表结构变更必须同时完成：
  1. 更新 / 新增实体与 `data-source.ts` 的 `entities` 列表；
  2. 更新 `server/sql/schema.sql`；
  3. 新增 `server/sql/migrations/YYYYMMDD_vX_Y_Z_<topic>.sql`：单事务、可重复执行（`IF NOT EXISTS` / 幂等检查）、不改动既有业务数据、不写入管理员账号；
  4. 更新 `docs/database.md`。
- 接口新增 / 修改必须更新 `docs/api.md`（含参数、响应、错误码与状态规则）；curl 流程变化同步 `docs/api-testing.md`。
- 健康检查保持双入口：`GET /health` 返回 `{ status: 'ok', service, version, time }`；`GET /api/health` 返回统一响应结构。版本发布时同步 `/health`、Swagger 版本与 `server/package.json`。
- 新增接口补充 Swagger 装饰器与标签；生产默认关闭 Swagger，不要改成默认开启。

## 完成后自检

- `cd server && npm run build` 通过。
- 涉及数据库：`npm run migration:run` 可执行；新增 SQL 在本地 PostgreSQL 连续执行两次验证幂等。
- 涉及接口：`ADMIN_PASSWORD=<密码> npm run test:e2e`（后端运行在 3000 端口）或按 `docs/api-testing.md` 手工验证；公开接口只返回 `published`、未授权管理接口返回 401。
- 确认未新增真实密钥、未放宽校验 / 限流、未修改 `synchronize`。
