# 校园食集（Campus Eats） · 项目目录结构

> 版本基线：`v0.7.0`（项目更名校园食集 Campus Eats；v0.3 店铺审核 / 榜单、v0.4 评价投票、v0.5 用户上传、v0.6 Supabase Auth 账号系统、v0.7 登录优先 / 社区帖子 / 投票 / 举报 / 发帖昵称 / 管理员信息均已落地）
> 技术栈：UniApp（Vue 3 + Vite）/ Vue 3 + Element Plus + Vite / NestJS 11 + TypeORM / PostgreSQL 16

## 1. 目录树

```text
campus-food-map/
├─ app/                              # UniApp 用户端（原生页面，H5 + Android 云打包）
│  ├─ index.html                     # 仅 H5 构建模板（App 端不加载）
│  ├─ vite.config.js / package.json
│  ├─ .env.development.example       # 开发环境接口地址模板（复制为 .env.development，不入库）
│  ├─ .env.production                # 正式环境接口地址（HTTPS 域名）
│  ├─ .env.example                   # 本地覆盖模板（复制为 .env.local）
│  ├─ src/
│  │  ├─ api/
│  │  │  ├─ request.js               # uni.request 封装：环境变量地址、超时、统一响应解包、Supabase Bearer Token 与 refresh 续期、地址校验
│  │  │  ├─ shop.js                  # 公开接口：店铺列表（100 条/页自动翻页）、详情、分类、健康检查
│  │  │  ├─ submit.js                # 上传店铺（需登录）、我的提交、公开图片上传
│  │  │  ├─ auth.js                  # Supabase Auth 代理接口：注册 / 登录 / 刷新 / 退出 / 资料 / 改密
│  │  │  └─ favorites.js             # 云端收藏：列表 / 同步 / 收藏 / 取消
│  │  ├─ data/sample-shops.json      # 内置示例数据（接口失败且无缓存时兜底）
│  │  ├─ pages/
│  │  │  ├─ index/index.vue          # 首页：同步状态、搜索、分类、排序、上传入口（未登录提示登录）、随机推荐
│  │  │  ├─ detail/detail.vue        # 详情：请求 /shops/:id，失败回退缓存，收藏（本地 + 云端同步）
│  │  │  ├─ submit-shop/index.vue    # 上传店铺（需登录）+ 我的提交（按账号）
│  │  │  ├─ favorite/favorite.vue    # 收藏：本地缓存 ∩ 店铺缓存，登录后与云端同步
│  │  │  ├─ rankings/index.vue / detail.vue   # 榜单列表 / 详情
│  │  │  ├─ login/index.vue          # 邮箱密码登录（Supabase Auth）
│  │  │  ├─ register/index.vue       # 邮箱密码注册（角色固定 user）
│  │  │  ├─ profile/index.vue        # 个人中心：资料、我的提交/收藏/上传、退出登录
│  │  │  ├─ my-submissions/index.vue # 我的提交：审核状态、驳回原因、审核记录
│  │  │  └─ settings/settings.vue    # 账号区块、刷新线上数据、接口地址、导出/导入、清除缓存、关于
│  │  ├─ components/
│  │  │  ├─ cf-icon/                 # 1.5px 超细线性 SVG 图标集
│  │  │  ├─ cf-nav/                  # 悬浮胶囊导航 + 全屏毛玻璃菜单
│  │  │  ├─ cf-button/               # 药丸按钮（内嵌圆形图标底托）
│  │  │  ├─ shop-card/               # 双层边框店铺卡（feature / default）
│  │  │  ├─ category-tabs/           # 分类筛选
│  │  │  ├─ sort-bar/                # 排序与「今天吃什么」
│  │  │  └─ empty-state/             # 空状态
│  │  ├─ utils/
│  │  │  ├─ constants.js             # 存储键（含会话/收藏同步键）、版本号、超时、分类、排序项（无硬编码接口地址）
│  │  │  ├─ storage.js               # 店铺缓存、meta、分类缓存、收藏、提交记录缓存、导入合并、数据归一化
│  │  │  ├─ session.js               # 本地登录会话读写（accessToken / refreshToken / user）
│  │  │  ├─ auth.js                  # 登录、注册、退出、资料更新、用户状态
│  │  │  ├─ favorites.js             # 云端收藏同步（首次并入、离线 dirty、保留本地缓存）
│  │  │  ├─ sync.js                  # 同步线上店铺与分类（成功覆盖缓存，失败保留本地）
│  │  │  ├─ export.js                # 导出收藏 / 店铺 JSON、导入、读取文件
│  │  │  ├─ validate.js              # 导入数据校验
│  │  │  ├─ format.js                # 时间格式化
│  │  │  ├─ filter.js / random.js / rhythm.js   # 搜索排序、随机推荐、非对称节奏
│  │  ├─ static/                     # logo.png、splash.png 及各密度 icon-*.png / splash-*.png
│  │  ├─ pages.json                  # v0.7.0 起登录页 pages/login/index 为第一项（登录 / 注册 / 游客登录），社区 community/index|detail|create|my-posts 与投票 votes/index|detail 共 17 个页面
│  │  ├─ manifest.json               # versionName v0.7.0 / versionCode 700；仅 INTERNET 权限；图标与启动图；H5 hash 路由
│  │  ├─ uni.scss / App.vue / main.js
│  └─ dist/build/                    # 构建产物（gitignore）：h5/ 与 app/（App 离线打包资源）
├─ admin/                            # Vue 3 管理后台（Element Plus + Pinia + Axios）
│  ├─ src/
│  │  ├─ api/
│  │  │  ├─ request.js               # axios、Bearer Token、refresh 自动续期、统一解包、401 事件
│  │  │  └─ auth.js / shops.js / categories.js / rankings.js / community.js / data.js
│  │  ├─ views/
│  │  │  ├─ Login.vue                # Supabase Auth 邮箱密码登录 + 管理员角色校验（不开放注册）
│  │  │  ├─ Dashboard.vue            # 已上架大卡 + 状态统计 + 最近新增店铺（按 createdAt）
│  │  │  ├─ Shops.vue                # 店铺列表、筛选分页、新增/编辑抽屉、上传、上下架、删除
│  │  │  ├─ Categories.vue           # 分类卡片、新增/编辑弹窗、删除
│  │  │  ├─ DataPage.vue             # JSON 导出/导入、系统信息
│  │  │  ├─ ShopReview.vue / Shops.vue # 店铺审核 / 管理（展示提交用户、审核人与审核记录）
│  │  │  └─ Password.vue             # 修改密码页（Supabase Auth，修改后重新登录）
│  │  ├─ layout/AdminLayout.vue      # 顶部悬浮胶囊导航与页面框架
│  │  ├─ components/                 # AppIcon（1.5px 线性图标）、CfButton（药丸 + 图标底托）
│  │  ├─ router/index.js             # hash 路由与登录守卫
│  │  ├─ store/auth.js               # Supabase 会话 token / refreshToken 与管理员 profile（localStorage）
│  │  ├─ styles/tokens.css           # 暖调色板 + Element Plus 变量覆写
│  │  └─ styles/base.css             # 纸纹颗粒、按钮、状态标签、通用页面样式
│  ├─ vite.config.js                 # /api、/uploads 代理到 127.0.0.1:3000
│  └─ .env.example                   # VITE_API_BASE_URL（留空走代理）
├─ server/                           # NestJS 11 + TypeORM 0.3 后端
│  ├─ src/
│  │  ├─ main.ts                     # /api 前缀、CORS、helmet、/uploads 静态、ValidationPipe、Swagger /api/docs（SWAGGER_ENABLED）
│  │  ├─ app.module.ts               # Config、TypeORM、Throttler 与全局 Guard / Interceptor / Filter
│  │  ├─ app.controller.ts           # GET /api/health
│  │  ├─ auth/                       # Supabase Auth 代理（注册/登录/刷新/退出/资料/改密）与 Supabase JWT 校验（HS256 + JWKS）
│  │  ├─ profiles/                   # profiles 实体与资料服务（角色默认 user）
│  │  ├─ favorites/                  # 云端收藏控制器 / 服务 / 实体
│  │  ├─ admins/                     # 已移除实体，历史 admins 表保留但不再用于登录（v0.6）
│  │  ├─ categories/                 # 公开分类 + 管理端分类 CRUD（admin-categories.controller）
│  │  ├─ shops/                      # 公开 / 管理端控制器、DTO、Service、shop / dish / shop_review 实体
│  │  ├─ upload/                     # 图片上传（MAX_FILE_SIZE 默认/最大 5MB、MIME + 扩展名 + 魔数校验、UUID 文件名）
│  │  ├─ dashboard/                  # 仪表盘统计
│  │  ├─ data/                       # JSON 导出 / 导入
│  │  ├─ rankings/                   # 榜单公开与管理接口、实体
│  │  ├─ community/                  # 评价与投票公开与管理接口
│  │  ├─ common/                     # 守卫（Supabase JWT / Roles）、装饰器（Public / RequireAuth / CurrentUser / Roles）、拦截器、过滤器、numeric 转换器
│  │  └─ database/                   # data-source、migrations、seeds
│  ├─ scripts/
│  │  ├─ smoke-test.py               # v0.6 接口端到端测试（53 项，需 ADMIN_EMAIL / ADMIN_PASSWORD）
│  │  ├─ rls-test.py                 # 本地临时库模拟 Supabase auth 角色验证 RLS（31 项）
│  │  └─ mock-supabase-auth.mjs      # 本地 Supabase Auth REST 模拟服务（仅开发测试）
│  ├─ uploads/                       # 上传图片（gitignore）
│  └─ .env.example                   # 数据库、Supabase Auth、上传、CORS、Swagger 开关
├─ data/sample-shops.json            # 后端种子示例数据
├─ docs/
│  ├─ PRD.md                         # 产品需求要点（v0.1 → v0.2）
│  ├─ database.md                    # PostgreSQL 表结构、索引、触发器、种子说明
│  ├─ api.md                         # REST 接口清单、响应规范、鉴权、用户端访问策略
│  ├─ deploy.md                      # 本地运行、环境变量、H5 部署、真机调试、HBuilderX 云打包
│  ├─ deploy-free.md                 # GitHub + Supabase + Render + Cloudflare Pages 免费云部署与检查清单
│  ├─ testing.md                     # 自动化记录、手工用例、测试记录模板
│  ├─ previews/                      # 用户端与管理后台预览截图
│  └─ CHANGELOG.md                   # 版本更新说明
├─ docker-compose.yml                # 本地 PostgreSQL 16（容器 campus-pg）
├─ .gitignore
└─ README.md                         # 本地运行步骤与功能总览
```

## 2. 各端职责与数据流

```text
用户端（原生 UniApp H5 / Android）
   ├─ 游客 ── GET /api/shops、/api/shops/:id、/api/categories、/api/rankings ──▶ 后端（仅返回 published / 已发布榜单）
   └─ 登录（Supabase Auth）── Bearer access token ── POST /api/shops、/api/favorites/**、/api/auth/profile ──▶ 后端 ──▶ PostgreSQL（profiles / shops / shop_reviews / favorites）
管理后台（admin）── Supabase Auth 邮箱密码登录（校验 profiles.role）──▶ /api/admin/*、/api/upload ──▶ 后端（JwtAuthGuard + RolesGuard）──▶ PostgreSQL
Supabase Auth（云端）── 密码 / 会话管理；JWT 由后端校验（HS256 或 JWKS）──▶ NestJS
```

- 用户端不使用 `<web-view>`，不加载本地 `index.html`；安装包由 HBuilderX 基于 `app/` 工程真机运行或云打包生成
- 后端是店铺数据的唯一权威来源；用户端网络成功时以线上 `published` 数据覆盖缓存，失败时读取本地缓存或内置示例
- 用户端收藏本地缓存 `campus_food_favorites` 保留，登录后自动与云端 `favorites` 同步；未登录时仅本地收藏
- 所有账号（含管理员）统一走 Supabase Auth；管理员角色保存在 `profiles.role`，仅由数据库配置；管理后台不直接访问数据库，全部经 REST API 并携带 Supabase access token

## 3. 分阶段目录启用

| 阶段 | 状态 | 说明 |
|---|---|---|
| `v0.1.0-test` | 已完成 | `app/` 本地版；用户端 `edit` 页面已在 v0.2 移除 |
| `v0.2.0-test` | 已完成 | 新增 `admin/`、`server/`、`docker-compose.yml`、`app/src/api/` 与缓存同步；榜单仅实体与表 |
| `v0.2.1-test` | 已完成 | 移除 WebView 壳工程与旧 APK；接口地址改由 `.env.*` 配置；补齐 H5 / 真机 / 云打包文档 |
| `v0.2.0-test` | 当前 | v0.2 云打包基线 + 后端/管理后台/用户端完善：上传配置、Swagger 开关、数据概览最近新增、独立修改密码页、无硬编码密钥；打包报告见 `docs/cloud-build-v0.2.0-test.md` |
| `v0.3.0` | 计划 | `app/src/pages/ranking/`、后台榜单页面、后端榜单模块与公开只读接口 |
| `v0.4.0` | 预留 | 评价、投票、举报、公告、统计模块 |

## 4. 关键约定

| 项 | 约定 |
|---|---|
| 用户端 API 地址 | 设置页保存 `campus_food_api_base` > `VITE_API_BASE_URL`（`.env.development` 局域网 IP（由 `.env.development.example` 复制，不入库）/ `.env.production` HTTPS 域名 / `.env.local`）> 未配置时回退缓存 / 示例，**无硬编码地址**；生产构建强制 HTTPS 且禁止 `localhost` / `127.0.0.1` |
| 用户端本地存储键 | `campus_food_shops`、`campus_food_meta`、`campus_food_categories`、`campus_food_favorites`、`campus_food_favorites_dirty`、`campus_food_favorites_synced_at`、`campus_food_api_base`、`campus_food_auth_session`、`campus_food_submissions`、`campus_food_reviews_<shopId>`、`campus_food_my_votes`、`campus_food_device_id`、`campus_food_nickname` |
| 用户端首页 | `src/pages.json` 第一项 `pages/index/index`；无 `<web-view>` |
| 店铺状态 | `pending` 待审核（新增 / 用户提交默认）/ `published` 已上架 / `rejected` 已驳回 / `offline` 已下架；公开接口只读 `published` 且分类 `active`；用户提交需登录并记录 `submitted_by` |
| 统一响应 | `{ code, message, data }`；分页 `{ list, total, page, pageSize, totalPages }` |
| 管理接口鉴权 | `Authorization: Bearer <Supabase access token>`；后端校验 Supabase JWT 并校验 `profiles.role in (admin, super_admin)`；公开接口用 `@Public()` 声明，方法级 `@RequireAuth()` 覆盖 |
| 构建产物 | 用户端 H5 `app/dist/build/h5/`；App 资源 `app/dist/build/app/`；管理后台 `admin/dist/`；APK 由 HBuilderX 云打包输出（不纳入仓库） |
| CORS | 非生产环境放行 `localhost` / `127.0.0.1` 任意端口与局域网私有网段；生产环境仅 `CORS_ORIGIN`（旧 `CORS_ORIGINS` 仅作回退） |
