---
alwaysApply: false
globs: app/**/*
---

# 用户端规则 · UniApp（Vue 3 + Vite）

> 适用于 `app/` 目录；通用硬约束与项目总纲见根目录 `AGENTS.md` 与 `.trae/rules/project_rules.md`。

## 工程结构与页面

- `app/` 是纯 UniApp CLI 工程（源码在 `app/src/`）：`pages.json` 注册页面，`manifest.json` 配置版本 / 权限 / AppID，页面放在 `app/src/pages/<name>/`，通用组件在 `app/src/components/`，工具在 `app/src/utils/`，接口封装在 `app/src/api/`。
- 首页必须保持 `pages/index/index` 为 `pages.json` 第一项；禁止引入 `<web-view>`、禁止恢复 WebView 壳工程或本地 HTTP 服务。
- 使用 Vue 3 `<script setup>` + Composition API（JavaScript）；样式使用 SCSS，可引用 `app/src/uni.scss` 的设计变量。
- 用户端不提供店铺新增 / 编辑 / 删除入口（上传店铺走公开提交流程，固定进入待审核）；店铺维护、审核、榜单、评价与投票管理在管理后台完成。

## 接口与地址约束

- 所有请求统一通过 `app/src/api/request.js`（`request / get / upload`）：自动解包 `{ code, message, data }`，成功 resolve `data`，失败 reject `Error`（网络错误带 `error.network`）；新接口在 `app/src/api/` 新增模块封装，不要在页面中直接散落 `uni.request`。
- 接口地址优先级：设置页保存的地址（`campus_food_api_base`）> `VITE_API_BASE_URL` > 未配置（`DEFAULT_API_BASE = ''`，直接失败并回退缓存 / 示例）。**禁止硬编码任何接口地址**，禁止把 `127.0.0.1`、`localhost`、`41485` 写入源码或配置作为正式地址。
- 开发环境通过 `app/.env.development`（由 `.env.development.example` 复制）填写电脑局域网 IP；生产环境使用 `app/.env.production` 的 HTTPS 地址。生产构建（`vite.config.js`）强制校验 HTTPS 并拒绝 `localhost / 127.0.0.1 / 0.0.0.0`，`request.js` 在正式构建中忽略非 HTTPS 地址。
- 上传图片使用 `upload('/upload/public', filePath)`（`uni.uploadFile`），字段名 `file`；单张 ≤ 5MB，仅 JPEG / PNG / WEBP。
- 接口失败必须按既有策略降级：优先读本机缓存；无缓存回退内置示例数据 `app/src/data/sample-shops.json`；不得白屏，并在界面显示数据来源（线上数据 / 本地导入 / 离线缓存 / 内置示例）。

## 数据、缓存与业务规则

- 存储键统一在 `app/src/utils/constants.js` 定义（如 `campus_food_shops`、`campus_food_meta`、`campus_food_categories`、`campus_food_favorites`、`campus_food_rankings`、`campus_food_reviews_<shopId>`、`campus_food_my_votes`、`campus_food_device_id`、`campus_food_submissions` 等）；新增存储键先加到常量文件，不散落魔法字符串。
- 同步流程见 `app/src/utils/sync.js`：成功覆盖店铺 / 分类缓存并写 `meta`（`source=api`、`syncedAt`、`apiBase`）；失败保留本地缓存；自动同步最小间隔 `SYNC_STALE_MS = 60s`；手动刷新可强制同步。
- 详情页按 `id` 请求 `GET /shops/:id`（携带 `deviceId` 获取 `hasVotedToday`），失败回退缓存；收藏只存本地 `campus_food_favorites`（仅 id），已下架店铺不展示。
- 公开列表与详情只展示后端返回的 `published` 店铺；榜单只展示 `published` 榜单与已上架店铺条目；评价只展示 `published` 评价。
- 用户上传店铺：`POST /shops` 携带 `deviceId`，提交成功提示「提交成功，等待审核」；新店铺固定 `pending / source=user`，不得在请求体传 `status / rating / source` 等多余字段（会被后端 400）；页面展示「我的提交」审核状态与驳回原因（`reviewNote`）；同一设备 10 分钟最多 5 次，429 时提示稍后再试。
- 匿名设备标识由 `app/src/utils/device.js` 生成并保存在 `campus_food_device_id`，格式需满足 `^[A-Za-z0-9_-]{8,64}$`；不采集手机号、IMEI 等真实身份信息；昵称仅保存在本机 `campus_food_nickname`。
- 评价 / 投票规则与后端一致：同设备同店每个 Asia/Shanghai 自然日限 1 条评价、1 票；取消投票只取消今日票；前端做表单校验（评分 1–5、内容 1–300 字）与失败重试，但不替代后端规则。

## 界面与交互规范

- 延续暖调杂志编辑风：画布 `#F6F1E7`、卡片 `#FFFDF8`、文字深墨 `#2A2420`、陶土红 `#B5462C`、橄榄绿 `#5F6B3A`；禁止纯黑 `#000` 与 Emoji，图标统一使用 `cf-icon`（1.5px 线性 SVG）。
- 使用 `uni.scss` 变量与 mixin（`cf-bezel-outer / cf-bezel-inner` 双层边框、`cf-serif`、`cf-num`、`cf-ellipsis`）；控件高度 32/40/52，点击热区 ≥ 40px，间距遵循 4n 体系；价格 / 评分 / 时间 / 计数使用等宽数字。
- 横向滚动分类栏沿用 `category-tabs` 的写法：`scroll-view scroll-x` + 内部 `inline-flex`，子项 `flex-shrink: 0`，每个分类独立胶囊背景（选中项浅陶土底 + 深色文字，未选中透明），长标签省略号，并设置 `scroll-into-view`（id 不能以数字开头，如 `cf-cat-{index}`）。
- 页面需具备加载态、空态、失败重试与离线缓存提示；表单有中文校验提示；不引入与现有设计 Token 冲突的颜色或字体。
- 点击事件注意 uni-app 组件事件命名冲突（如店铺卡片用 `select` 而非 `tap` 透传），修改交互后需在 H5 实际验证。

## 构建与验证

- 开发：`cd app && npm run dev:h5`（端口 5174，`host: 0.0.0.0`）；生产 H5：`npm run build:h5`（产物 `app/dist/build/h5/`，自动复制 `public/_redirects`）；App 离线资源：`npm run build:app`（产物 `app/dist/build/app/`）。
- APK 只能由 HBuilderX 真机运行或云打包生成；`manifest.json` 仅保留 `INTERNET` 权限、`usesCleartextTraffic: false`，版本发布同步 `versionName / versionCode`、`package.json`、`constants.js` 的 `APP_VERSION`。
- 完成后扫描确认：`app/src` 与生产构建产物不得命中 `web-view`、`127.0.0.1`、`localhost`、`41485`（说明：`index.html` 仅可作为 H5 回退配置，不得作为 App 入口）；H5 控制台与页面错误为 0；接口不可达时能回退缓存 / 内置示例且不白屏。
