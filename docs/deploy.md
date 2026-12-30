# 校园食集（Campus Eats） · 部署与打包操作手册（v0.2.0-test）

> **重要说明**：v0.2.1 起移除了 v0.1 / v0.2 初版基于 Android WebView + 本地 HTTP 服务的壳工程（它会加载 `http://127.0.0.1:<随机端口>/index.html`，在部分设备上报 `net::ERR_HTTP_RESPONSE_CODE_FAILURE`）。当前 `app/` 为纯 UniApp 原生工程：`pages.json` 首页是 `pages/index/index`，没有 `<web-view>`，店铺数据全部通过 `uni.request` 请求 NestJS API；接口地址由环境变量配置。**Android 安装包统一使用 HBuilderX 真机运行 / 云打包生成。**

> **免费云部署**：使用 GitHub + Supabase PostgreSQL + Render（NestJS）+ Cloudflare Pages（管理后台 / H5）的完整步骤、环境变量示例、CORS 配置、`_redirects` 与部署检查清单见 [`docs/deploy-free.md`](deploy-free.md)。本手册聚焦本地运行、局域网真机调试与 HBuilderX 云打包。

## 一、本地全栈运行

完整命令见 `README.md`「本地运行步骤」，速查顺序：

```bash
# 1. PostgreSQL 16（docker-compose.yml 已提供）
docker compose up -d postgres

# 2. 后端 NestJS（http://localhost:3000/api，Swagger /docs）
cd server && cp .env.example .env && npm install
npm run migration:run
npm run seed
npm run start:dev

# 3. 管理后台（http://localhost:5173）
cd admin && cp .env.example .env && npm install && npm run dev

# 4. 用户端 H5（http://localhost:5174）
cd app && cp .env.example .env.local   # 修改为电脑局域网 IP 后
npm install && npm run dev:h5
npm run build:h5                       # 产物 app/dist/build/h5/
```

- 管理员账号：`ADMIN_USERNAME`（默认 `admin`）+ 你自己在 `server/.env` 设置的 `ADMIN_PASSWORD`（8–64 位且含字母与数字）；源码与 `.env.example` 不含可用密码，首次登录后请修改密码
- 种子数据：8 个分类、10 家店铺（8 家 `published`、1 家 `pending`、1 家 `offline`）；公开接口只返回 8 家已上架店铺
- 接口冒烟测试：`ADMIN_USERNAME=admin ADMIN_PASSWORD='<管理员密码>' npm run test:e2e`（82 项断言，需后端运行在 3000 端口，会写入并清理测试数据）；接口测试顺序与 curl 示例见 [`docs/api-testing.md`](api-testing.md)

### 关键环境变量（`server/.env`）

| 变量 | 默认值 | 说明 |
|---|---|---|
| `NODE_ENV` | `development` | `production` 时启用生产 CORS、JWT 强度校验并默认关闭 Swagger |
| `PORT` | `3000` | 后端监听端口（监听 `0.0.0.0`，局域网真机可访问） |
| `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` | `127.0.0.1` / `5432` / `postgres` / **必填（无默认）** / `campus_food` | 本地 PostgreSQL 连接；未设置 `DB_PASSWORD` 会启动失败（本地示例值见 `server/.env.example`，生产请使用强密码或 `DATABASE_URL`） |
| `DATABASE_URL` | 空 | 托管 PostgreSQL 连接串（优先生效；远程默认启用 SSL） |
| `JWT_SECRET` / `JWT_EXPIRES_IN` | 占位符 / `7d` | 至少 32 位随机串；开发未配置时仅生成进程级随机密钥并告警，生产必须显式配置 |
| `UPLOAD_DIR` / `MAX_FILE_SIZE` / `PUBLIC_BASE_URL` | `uploads` / `5242880` / `http://localhost:3000` | 上传目录、单张大小上限（最大 5MB）、返回给前端的图片域名 |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | `admin` / 空 | 首次启动或 `seed` 创建管理员时使用；未填写有效密码时跳过创建/报错，不使用默认密码 |
| `CORS_ORIGIN` | `http://localhost:5173,...` | 允许跨域的管理后台 / H5 来源，逗号分隔（旧变量 `CORS_ORIGINS` 仅在未设置 `CORS_ORIGIN` 时回退） |
| `SWAGGER_ENABLED` | `true` | 是否开放 `/api/docs`；生产默认 `false`，显式设置 `true` 才开放 |

> CORS 规则：**非生产环境**放行 `localhost` / `127.0.0.1` 任意端口与局域网私有网段来源（`10.x`、`172.16-31.x`、`192.168.x` 任意端口），方便 H5 在局域网调试；生产环境只放行 `CORS_ORIGIN` 白名单中的域名，禁止 `*` 与本地地址。

## 二、用户端接口地址（环境变量配置）

用户端不硬编码任何接口地址。`app/src/api/request.js` 的优先级：

1. **设置页保存的地址**（`campus_food_api_base`，仅本机，适合临时切换）
2. **构建期环境变量 `VITE_API_BASE_URL`**
3. 未配置 → 不发起请求，直接读取本地缓存 / 内置示例数据

| 文件（位于 `app/`） | 生效场景 | 填写要求 | 仓库示例值 |
|---|---|---|---|
| `.env.development`（由 `.env.development.example` 复制，不入库） | `npm run dev:h5`、HBuilderX 真机运行（开发模式） | 电脑**局域网 IP**，如 `http://192.168.1.100:3000/api` | 模板 `app/.env.development.example` |
| `.env.production` | `npm run build:h5`、HBuilderX 云打包发行 | **HTTPS 域名**，如 `https://api.example.com/api` | `https://api.example.com/api`（需替换） |
| `.env.local`（自行创建，已 gitignore） | 当前机器所有模式，优先级最高 | 同上 | 参考 `.env.example` |

- 只填「协议 + 主机 + 端口」时自动补 `/api`（如 `http://192.168.1.100:3000` → `http://192.168.1.100:3000/api`）
- 生产构建（`npm run build:h5` / `build:app`）会校验 `VITE_API_BASE_URL` 必须为 `https://`，并拒绝 `localhost` / `127.0.0.1`；本地 `npm run dev:h5` 仍可使用局域网 HTTP 地址
- 开发机局域网 IP 查询：Windows `ipconfig` / macOS `ipconfig getifaddr en0` / Linux `hostname -I`
- 手机与电脑需在同一 Wi-Fi；后端监听 `0.0.0.0:3000`（默认）；电脑防火墙放行 TCP 3000
- 自检：手机浏览器打开 `http://<电脑IP>:3000/api/health`，返回 `{"code":0,"message":"ok","data":{"status":"ok",...}}` 即网络通畅；根路径 `/health` 返回 `{"status":"ok",...}`

**接口失败时的回退逻辑**

1. 启动时 `uni.request` 拉取 `GET /api/shops`（100 条/页自动翻页）与 `GET /api/categories`
2. 成功 → 覆盖缓存 `campus_food_shops`，写入 `campus_food_meta`（`source='api'`、`syncedAt`、`apiBase`）
3. 失败（未配置地址 / 不可达 / 超时 / 5xx）→ 读取本地缓存并显示「离线缓存 · 最后同步 …」；无缓存则展示内置示例数据（`source='sample'`，来自 `app/src/data/sample-shops.json`）
4. 详情页 `GET /api/shops/:id` 失败时回退缓存，不影响浏览与收藏

## 三、H5 运行与部署

### 1. 本地开发

```bash
cd app
cp .env.example .env.local     # 填入电脑局域网 IP，例如 VITE_API_BASE_URL=http://192.168.1.100:3000/api
npm install
npm run dev:h5                 # http://localhost:5174
```

- Vite 已监听 `0.0.0.0:5174`，同一局域网内可用手机浏览器访问 `http://<电脑IP>:5174` 进行移动端预览
- 修改 `.env.development` / `.env.local` 后需重启 dev server 生效

### 2. 生产构建与静态托管

```bash
cd app
# 确认 .env.production 已改为正式 HTTPS 域名，例如：
# VITE_API_BASE_URL=https://api.example.com/api
npm run build:h5               # 产物 app/dist/build/h5/
```

1. 将 `app/dist/build/h5/` 全部文件上传至静态站点根目录（GitHub Pages / Netlify / Vercel / COS / OSS 均可）
2. **启用 HTTPS**；`manifest.json` 已设 H5 router `mode: "hash"`、`base: "./"`，静态托管无需额外 rewrite
3. 将 H5 的访问地址加入后端 `CORS_ORIGIN`（如 `https://food.example.com`），`server/.env` 重启生效
4. 若 H5 为 HTTPS，接口地址也必须是 HTTPS（浏览器会拦截混合内容）；可在后端前加 Nginx / Caddy 反向代理并配置证书
5. 页面或分享文案中标注「测试版」

> 用户端数据：店铺缓存、收藏、接口地址均保存在浏览器 / App 本地，不同设备不自动同步；清除站点数据会清空本地缓存与收藏，建议先导出收藏 JSON 备份。

### 3. 管理后台生产构建

```bash
cd admin
VITE_API_BASE_URL=https://api.example.com/api npm run build   # 产物 admin/dist/
```

- 产物为纯静态文件（hash 路由、`base: './'`），可直接放到任意静态站点
- 开发环境 `.env` 留空时，Vite 将 `/api`、`/uploads` 代理至 `http://127.0.0.1:3000`
- 生产环境后端需允许管理后台域名跨域，并保证 `PUBLIC_BASE_URL` 与对外访问的 API 域名一致（图片地址由它拼出）

## 四、真机调试（HBuilderX）

### 1. 准备工作

- 安装 [HBuilderX](https://www.dcloud.io/hbuilderx.html)（建议 App 开发版，最新正式版）
- 注册并登录 DCloud 账号（获取 AppID 与云打包需要）
- 手机开启开发者选项与 USB 调试，USB 连接电脑（或确保手机与电脑同一局域网）
- 项目素材：应用图标 `app/src/static/logo.png`、启动页 `app/src/static/splash.png`

### 2. 导入工程

1. HBuilderX → 文件 → 导入 → 从本地目录导入 → 选择 **`campus-food-map/app`** 整个目录（这是 UniApp CLI 工程，`package.json` 与 `src/` 同级；不要只导入 `src`）
2. 如目录中没有 `node_modules`，先在 `app/` 执行 `npm install`（HBuilderX 可识别项目自带编译器）
3. 打开 `app/src/manifest.json` → 基础配置 → 查看/重新获取 AppID（当前已配置真实 AppID `__UNI__EE3DA10`）

### 3. 配置开发环境接口

1. 编辑 `app/.env.development`（或 `app/.env.local`）：`VITE_API_BASE_URL=http://<电脑局域网IP>:3000/api`
2. 启动后端：`cd server && npm run start:dev`（监听 `0.0.0.0:3000`）
3. 手机浏览器访问 `http://<电脑IP>:3000/api/health` 自查连通性

### 4. 运行到 Android 设备

1. HBuilderX → 运行 → 运行到手机或模拟器 → 选择已连接的 Android 设备（首次会自动安装「HBuilder 标准基座」）
2. 编译完成后设备自动打开应用；控制台可查看原生日志与 JS 日志
3. 验证要点：
   - 应用内页面为原生 UniApp 页面（首页路由 `pages/index/index`），地址栏不会出现 `127.0.0.1:xxxxx/index.html`
   - 首页显示 8 家线上店铺，顶部状态为「线上数据 · 同步于 …」
   - 断网或停掉后端后点击「刷新数据」→ 显示「离线缓存 · 最后同步 …」，仍可浏览与查看详情；清除缓存且接口不可达时显示内置示例数据（10 家）
   - 若一直显示「内置示例数据」：检查 `.env.development` 的 IP、手机是否同一 Wi-Fi、电脑防火墙 3000 端口、后端是否监听 `0.0.0.0`

> HBuilderX 真机运行使用开发模式，读取 `.env.development`（Vite 环境变量在编译期内联，修改后需重新运行）。

## 五、Android 云打包（HBuilderX + DCloud 公共测试证书）

### 1. 打包前检查

| 配置项 | 位置 | 要求 |
|---|---|---|
| 应用名称 | `app/src/manifest.json` → `name` | 校园食集（Campus Eats） |
| 版本 | `versionName` / `versionCode` | 当前 `v0.2.0-test` / `200` |
| AppID | `manifest.json` → `appid` | 已配置真实 AppID `__UNI__EE3DA10`（更换 DCloud 账号时需重新获取） |
| 正式接口地址 | `app/.env.production` | 必须为 HTTPS 线上域名；当前已配置 `https://campus-food-map-api-production.up.railway.app/api`（线上 20 项测试已通过） |
| 图标 / 启动页 | `app/src/static/` | 已配置 `icon-mdpi/hdpi/xhdpi/xxhdpi/xxxhdpi.png` 与 `splash-hdpi/xhdpi/xxhdpi.png` |
| 明文 HTTP | `manifest.json` → `app-plus.distribute.android.usesCleartextTraffic` | `false`（仅允许 HTTPS；开发调试使用标准基座与 `.env.development`） |
| 权限 | `manifest.json` → `app-plus.distribute.android.permissions` | 仅 `INTERNET` |
| 屏幕方向 | `screenOrientation` | 竖屏 `portrait-primary` |
| 最低系统 | `minSdkVersion` | 23（Android 6.0+）；测试建议 Android 8.0+ |

### 2. 生成 APK

1. HBuilderX 菜单：**发行 → 原生 App-云打包**
2. 平台勾选 Android，包名使用默认（或自定义，如 `com.campus.foodmap`）
3. 证书选择 **「使用 DCloud 公用测试证书 / 公共测试证书」**（仅用于测试，不要使用自有正式 keystore）
4. 确认版本号与接口地址后提交打包，等待云端返回下载链接
5. 下载 APK 并重命名为 `campus-food-map-v0.2.0-test.apk`，仅分发给测试人员，**不作为正式版发布**
6. 正式发布：在 HBuilderX 配置自有 Android 证书（keystore）、将 `.env.production` 指向 HTTPS 域名、关闭 `usesCleartextTraffic`，重新云打包

> 云打包产物是真正的 UniApp App（`#ifdef APP-PLUS` 生效）：数据通过 `uni.request` 请求 API；JSON 导出写入应用文档目录并支持剪贴板兜底；文件选择器导入在 App 端不可用时，使用设置页「粘贴 JSON 导入 / 读取剪贴板」。
> 若使用 HBuilderX 本地打包 / 离线打包，需本机配置 Android SDK 与 Gradle；云打包无需本地 SDK，推荐用于测试版。`npm run build:app` 仅产出 `app/dist/build/app/` 离线打包资源，不直接生成 APK。

## 六、真机测试范围（Android 8.0+）

- 首次启动：原生页面正常渲染；未配置接口或接口不可达时显示内置示例数据 + 顶部状态提示
- 配置局域网接口后：同步线上已上架店铺（8 家），状态为「线上数据」
- 管理后台下架某店铺 → 用户端下拉刷新或「刷新数据」后该店铺消失；重新上架后恢复
- 搜索、分类筛选、评分 / 价格排序
- 店铺详情：推荐菜（含价格）、标签、简介、更新时间；收藏与取消收藏
- 收藏页：只展示已上架且已收藏的店铺
- 随机推荐：「今天吃什么」从当前筛选结果抽取，可跳转详情
- 断网 / 关闭后端：首页显示「离线缓存」仍可浏览；详情页回退缓存；恢复网络后同步成功；无缓存时展示内置示例数据
- JSON：导出收藏 JSON、导入 JSON 文件（App 端使用粘贴 / 剪贴板兜底）、非法 JSON 报错且数据不变
- 设置页：清除店铺缓存后收藏保留，重新进入可再次同步；版本显示 `v0.2.0-test`
- 关闭应用重启后：店铺缓存、收藏、接口地址保留
- 是否存在闪退、错位、遮挡（尤其顶部悬浮胶囊导航与全屏菜单）
- 状态栏文字颜色（自定义导航下应为深色文字，浅色背景）
- 字体是否正常加载（标题衬线体、正文无衬线体），未出现系统默认字体回退

测试记录填写模板见 `docs/testing.md`。

## 七、常见问题

| 现象 | 排查 |
|---|---|
| 打开 APK 出现 `http://127.0.0.1:xxxxx/index.html` 与 `ERR_HTTP_RESPONSE_CODE_FAILURE` | 安装的是旧的 WebView 壳测试包（已废弃并移除）。请卸载后使用 HBuilderX 云打包的新 APK；当前工程无 `<web-view>`，首页为 `pages/index/index` |
| 用户端一直显示「内置示例数据」 | 后端是否启动（`curl http://<电脑IP>:3000/api/health`）；`.env.development` 是否填了电脑局域网 IP（不是 `localhost` / `127.0.0.1`）；手机与电脑是否同一 Wi-Fi；电脑防火墙是否放行 3000 端口；修改 `.env` 后是否重新编译运行 |
| 用户端显示「离线缓存」 | 本次同步失败（后端不可达 / 超时 / 跨域被拒），当前展示上次同步成功的缓存；恢复后点「刷新数据」或下拉刷新。自动同步最短间隔 60 秒，刚同步过时重进不会立即请求 |
| HBuilderX 真机运行报 AppID 无效 | 打开 `app/src/manifest.json` → 重新获取 AppID（需登录 DCloud 账号） |
| 云打包失败或提示缺少 AppID | 同上；并确认已登录 DCloud 账号、网络可访问 DCloud 云打包服务。本次实测 CLI 未登录返回 `user not login`，见 `docs/cloud-build-v0.2.0-test.md` |
| 安卓真机请求 HTTP 局域网地址失败 | 正式测试包已设置 `usesCleartextTraffic: false`，仅允许 HTTPS；开发调试请使用 HBuilderX 标准基座并配置 `.env.development` 局域网地址 |
| H5 手机浏览器访问接口跨域失败 | 确认后端为非生产模式（自动放行 `192.168.*` 等私有网段）或把 H5 地址加入 `CORS_ORIGIN` 后重启后端 |
| 管理后台接口 401 | Token 过期或已修改密码，请重新登录；后端 `JWT_SECRET` 变更会使旧 Token 全部失效 |
| 图片上传失败 | 仅支持 jpg/jpeg/png/webp 且 ≤ 5MB；检查 `server/uploads` 目录可写、`PUBLIC_BASE_URL` 是否配置正确 |
| 数据库连接失败 | `docker compose ps` 查看 `campus-pg` 是否健康；核对 `.env` 中 `DB_*` 与 `docker-compose.yml` 一致 |
| 分类删除报 409 | 分类下仍有店铺，需先调整或删除店铺；仅 `super_admin` 可删除分类 |
| 迁移 / 种子重复执行 | 迁移已执行会被记录跳过；`seed` 幂等（仅补齐缺失数据，已有店铺不重复写入） |

## 部署区域与数据库就近（v0.9.4）

- 生产数据库 Supabase 项目位于 **AWS eu-west-1（爱尔兰）**，连接串为 `aws-1-eu-west-1.pooler.supabase.com:5432`。
- Railway 服务 `campus-food-map-api` 的部署区域已调整为 **`ams` / `europe-west4`（阿姆斯特丹）**，与 Supabase 同属欧洲区域。
  - 调整方式：Railway 服务设置中的 Region / `deploy.multiRegionConfig`（GraphQL `serviceInstanceUpdate` 的 `multiRegionConfig: { "ams": { "numReplicas": 1 } }`），保存后重新部署生效。
  - 校验方式：`GET /health` 的 `database.latencyMs`（服务端 `SELECT 1` 往返耗时）应从约 180ms 降到 20–30ms。
- 调整前后实测（同一 `/health` 接口、同为生产环境）：

| 指标 | 调整前（默认区域） | 调整后（`ams`） |
|---|---|---|
| `database.latencyMs` | 175–186ms | **22.8ms（约 8 倍提升）** |
| 热请求服务端 p50 | 约 198ms | **2.7ms** |
| 冷启动首个请求 p50 | 750–2018ms | 750ms（仍受进程启动与连接建立影响） |
| 店铺详情（8 条 SQL） | 1.5–3.4s | 0.9–1.5s |

- 区域已通过 `server/railway.json` 的 `deploy.multiRegionConfig` 固定为 `ams`，每次 `railway up` 都会沿用；该文件属于 Railway 旧版 config-as-code（官方提示 2027-01-01 前继续可用），后续迁移到 `.railway/railway.ts` 时需保留同样的区域配置。
- 最终复测（2026-12-30，`ams` 部署）：`/health` 数据库往返 18–22ms；服务端冷启动窗口 p50 0.5ms、p95 159.9ms、max 266.5ms；外部访问 p50：分类 / 榜单 / 投票 / 店铺详情约 200ms，店铺列表 441ms，帖子列表 287ms（含本机到 Railway 的 TLS 握手）。
- 注意：修改区域会触发一次重新部署（短暂 502），请在低峰期执行；换环境部署前先确认 Supabase 所在区域，再选择对应 Railway 区域。
