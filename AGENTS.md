# AGENTS.md · 校园美食地图

> 适用范围：本仓库三端（`app/`、`admin/`、`server/`）全部代码、文档与提交。
> 当前版本基线：**v0.5.0**（以 `README.md`、三端 `package.json`、`app/src/manifest.json`、`app/src/utils/constants.js` 为准）。
> 跨工具通用：在 Trae（开启「将 AGENTS.md 包含在上下文中」）、Cursor、Claude Code、Windsurf 等 IDE 中均可生效。
> Trae 模块专属补充规则见 `.trae/rules/`（`backend/`、`frontend/`、`app/`），提交信息规则见 `.trae/rules/git-message.md`。

---

## 一、项目介绍

校园美食地图收录校内食堂窗口、校内小吃与周边餐饮，由三端组成：

| 模块 | 技术栈 | 目录 | 默认地址 |
| --- | --- | --- | --- |
| 用户端（H5 + Android） | UniApp（Vue 3 + Vite，原生页面） | `app/` | H5 开发 `http://localhost:5174` |
| 管理后台 | Vue 3 + Element Plus + Vite + Pinia | `admin/` | 开发 `http://localhost:5173` |
| 后端 API | NestJS 11 + TypeORM 0.3 + PostgreSQL 16 | `server/` | `http://localhost:3000/api`（Swagger `/api/docs`） |

数据流：用户端通过 `uni.request` 只读公开接口（仅 `published` 店铺、启用分类、已发布榜单）；管理后台不直接访问数据库，全部经 REST API + Bearer Token；后端是店铺数据的唯一权威来源。用户端网络成功时覆盖本地缓存，失败时读取缓存，无缓存回退内置示例数据（`app/src/data/sample-shops.json`）。

当前版本（v0.5.0）主要能力：

- 店铺目录、分类、搜索、排序、收藏、随机推荐、JSON 导入导出
- 店铺后台审核（`pending / published / rejected / offline`）与来源区分（`admin / user`）
- 榜单管理（`draft / published / offline`）与公开只读榜单
- 店铺评价（`published / hidden`，同设备同店每日限 1 条）与人气投票（同设备同店每日 1 票）
- 用户端上传店铺（公开 `POST /api/shops`，固定 `pending`、`source=user`，同设备 10 分钟最多 5 次）与「我的提交记录」
- 公开封面图上传（同 IP 10 分钟最多 10 张，单张 ≤ 5MB，MIME + 扩展名 + 魔数三重校验）

---

## 二、本地启动与验证

### 1. 环境要求

- Node.js 20+（验证环境 Node 22）与 npm
- PostgreSQL 16（推荐 Docker：`docker compose up -d postgres`，库名 `campus_food`）
- Git 2.30+；Android 真机 / 云打包需安装 HBuilderX

### 2. 环境变量（只填本机，切勿提交）

```bash
cp server/.env.example server/.env
# 至少填写：DB_PASSWORD、JWT_SECRET（openssl rand -hex 32）、ADMIN_PASSWORD（8–64 位且含字母与数字）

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
# 全新本地库还需按顺序执行 server/sql/migrations/*.sql（v0.3→v0.5 增量 SQL，单事务、可重复执行），详见 docs/migrate-to-trae.md
npm run seed               # 可选：初始化管理员 / 分类 / 示例店铺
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
| 接口冒烟 | `ADMIN_PASSWORD=<管理员密码> npm run test:e2e`（需后端运行在 3000 端口） | 全部断言通过 |
| 管理后台构建 | `cd admin && npm run build` | 输出 `admin/dist/` |
| 用户端构建 | `cd app && npm run build:h5` / `npm run build:app` | 通过；生产构建拒绝非 HTTPS 与本地地址 |

> APK 只能由 HBuilderX 真机运行或云打包生成，仓库不包含自建 WebView 壳；`release/` 与构建产物不入库。

---

## 三、核心业务规则（不得绕过）

### 1. 统一响应与错误码

- 成功：`{ "code": 0, "message": "ok", "data": ... }`（由全局 `TransformInterceptor` 包装，控制器直接返回业务数据）
- 失败：`{ "code": <HTTP 状态码>, "message": "<可直接展示的中文说明>", "data": null }`
- 分页：`{ list, total, page, pageSize, totalPages }`
- 错误码：`400 / 401 / 403 / 404 / 409 / 413 / 429 / 500`；任何响应不得包含 `password_hash`、`JWT_SECRET`、内部堆栈、SQL 或文件路径
- 全局 `ValidationPipe` 开启 `whitelist + forbidNonWhitelisted`：DTO 未声明字段直接 400

### 2. 鉴权与守卫链

- 全局守卫顺序：限流（120 次/分钟，登录 10 次/分钟）→ JWT 鉴权（`@Public()` 白名单）→ 角色校验（如删除分类仅 `super_admin`）
- 管理接口使用 `Authorization: Bearer <token>`（HS256，`JWT_EXPIRES_IN=7d`）；公开接口必须显式 `@Public()`
- 密码 bcrypt（cost 10）存储；源码、`.env.example`、种子脚本、公开 SQL 中不得写死可用密码或真实密钥
- 生产环境缺少 `JWT_SECRET` 或长度不足 32 位 / 使用示例值时拒绝启动；`ADMIN_PASSWORD` 缺失或强度不足时 seed 直接退出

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

- 新增店铺（含管理端）固定 `pending`，请求体传 `status` 等字段直接 400；用户提交固定 `source=user`、`submitter_device_id` 记录设备
- **公开接口（列表 / 详情 / 分类 / 榜单 / 评价 / 投票 / 上传店铺）只读 `status='published'` 且分类 `status='active'` 的店铺**；`pending / rejected / offline` 在公开列表不可见、详情 404
- 管理端 `status=pending` 时，用户提交的店铺优先展示；驳回原因通过「我的提交记录」返回用户端
- 店铺 `source` 仅管理端可见；公开接口不返回 `submitterDeviceId`，管理端设备标识脱敏（首 4 + `****` + 末 4，长度 ≤ 8 显示 `****`）

### 4. 榜单、评价与投票

- 榜单 `status`：`draft / published / offline`；新建默认 `draft`，直接传 `published` 400；公开接口只返回 `published`
- 榜单只能添加 `published` 店铺；发布前校验标题非空、至少一个店铺、全部店铺已上架；公开榜单详情只展示 `published` 且分类 `active` 的店铺条目，按 `ranking_items.sort` 升序
- 删除榜单 / 删除店铺会同步清理 `ranking_items`（事务 + 外键 CASCADE）
- 评价 `status`：`published / hidden`；公开列表只返回 `published`，并返回 `averageRating / reviewCount`
- `deviceId` 必须匹配 `^[A-Za-z0-9_-]{8,64}$`；同一设备对同一店铺每个 Asia/Shanghai 自然日限 1 条评价、1 票（并发冲突由唯一约束兜底转 400）；取消投票仅删除今日记录，取消后可重投
- 公开接口不返回评价 / 投票的 `deviceId`、`status`；管理端 `deviceId` 脱敏展示
- 店铺列表 / 详情 / 管理端返回 `voteCount / todayVoteCount / reviewCount / reviewAvg`；详情传合法 `deviceId` 时返回 `hasVotedToday`
- 店铺公开提交与公开图片上传有限流（内存滑动窗口：设备 10 分钟 5 次 / IP 10 分钟 10 张），超出 429 并记录日志

### 5. 用户端数据与离线策略

- 接口地址优先级：**设置页保存的地址** > `VITE_API_BASE_URL` > 未配置（请求失败并回退缓存 / 示例）；**禁止硬编码任何接口地址**
- 生产构建（H5 / 云打包）强制要求 HTTPS，拒绝 `localhost` / `127.0.0.1` / 内网 IP / `41485`；`app/.env.production` 只放线上 HTTPS 地址
- 同步线上数据成功 → 覆盖店铺 / 分类缓存并写 `campus_food_meta`；失败 → 读取缓存并提示「离线缓存」；无缓存 → 回退内置示例数据，不得白屏
- 详情页接口失败回退缓存；收藏只存本地 `campus_food_favorites`（仅 id）
- 用户端不提供店铺编辑 / 删除入口，店铺维护、审核、榜单、评价与投票管理统一在管理后台完成

### 6. 图片上传

- 仅允许 JPEG / PNG / WEBP，**MIME + 扩展名 + 文件魔数三重校验**；单张默认且上限 5MB（`MAX_FILE_SIZE` 只能调小）
- 文件名为 `YYYYMM/<uuid>.<ext>`，落盘 `server/uploads/`；`PUBLIC_BASE_URL` 生产环境必须为 HTTPS 且禁止回环地址
- 公开上传接口 `POST /api/upload/public` 需按 IP 限流；管理上传 `POST /api/upload` 需 JWT

---

## 四、安全红线（强约束）

- 禁止提交 `.env`、`.env.local`、`app/.env.development`、真实 `DATABASE_URL`、`JWT_SECRET`、管理员密码、Supabase `service_role` key，以及任何 `.npmrc` 中的私有 token
- 禁止提交 `node_modules/`、`dist/`、`build/`、`unpackage/`、`uploads/`、`release/`、`*.log`
- 禁止在源码中硬编码接口地址、密钥、默认管理员密码；禁止把 `127.0.0.1`、`localhost`、`41485` 作为正式接口地址
- 禁止在用户端引入 `<web-view>` 或恢复自建 WebView 壳工程；首页必须以 `pages/index/index` 为首个页面
- 正式环境必须 HTTPS；生产 CORS 只放行 `CORS_ORIGIN` 白名单，禁止 `*` 与 `localhost` / `127.0.0.1`
- 禁止将 TypeORM `synchronize` 改为 `true`；生产表结构只通过迁移 SQL 维护
- 禁止绕过店铺状态机、公开接口 `published` 过滤、榜单只含 `published` 店铺、`ValidationPipe` 白名单或设备每日限次规则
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
