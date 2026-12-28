# 校园食集（Campus Eats） v0.2.0-test · Android 云打包执行报告

> **v0.3.0 更新（2026-12-28 05:20 UTC+8）**：DCloud 账号完成手机号验证后，v0.3.0 已改用**云端证书**（`--android.androidpacktype 3`）云打包成功，安装包保存在 `release/campus-food-map-v0.3.0.apk`（`versionName v0.3.0` / `versionCode 300`，SHA-256 与包内检查见 [`docs/deploy-status-v0.3.0.md`](deploy-status-v0.3.0.md)）。本文件保留为 v0.2.0-test 时期的云打包检查与阻塞记录，仅供追溯；当前交付以 v0.3.0 记录为准。

> **状态更新（2026-12-28 04:15 UTC+8）**：线上部署与 20 项线上测试现已全部通过（接口 17/17、管理后台 7/7、H5 14/14），后端为 Railway 新加坡节点 `https://campus-food-map-api-production.up.railway.app`，`app/.env.production` 已写入该 HTTPS 接口。APK 仍未产出；真实 AppID 已配置为 `__UNI__EE3DA10`，当前仅剩 **DCloud 账号登录** 一项输入；最新进度与交付状态以 [`docs/deploy-status-v0.2.0-test.md`](deploy-status-v0.2.0-test.md) 为准，下方 02:05 的检查记录中关于「占位接口域名 / 未上线」的描述为当时状态。

> 执行时间：2026-12-28 02:05:40（UTC+8）
> 目标版本：`0.2.0` / 版本名称 `v0.2.0-test` / `versionCode 200`
> 打包方式：HBuilderX 5.39 Linux CLI（`cli pack`），Android、DCloud 公共测试证书、正式测试包（非自定义调试基座）

## 结论（先看这里）

**本次没有产出 APK，也没有云端下载地址。** 云打包在提交阶段被 DCloud 登录校验拦截，不能绕过，也不应伪造下载链接：

```text
# 实际执行
cli pack --project /workspace/campus-food-map/app --platform android \
  --android.packagename com.campus.foodmap --android.androidpacktype 1

02:01:39.467 user not login
```

即使先登录，还有两项必须由你补充的信息：

| 阻塞项 | 当前值 | 为什么必须处理 |
|---|---|---|
| DCloud 账号登录 | 未登录（环境内无账号凭据） | HBuilderX 云打包与本地发行命令都要求登录 |
| DCloud AppID | `__UNI__000000`（占位值） | 真实 AppID 只能在登录 DCloud 账号后由 HBuilderX「重新获取 AppID」分配 |
| 线上 HTTPS API | `https://your-backend.onrender.com/api`（占位域名） | 正式包需要可访问的线上接口；否则安装后只能回退缓存 / 示例数据 |

> 旧问题 `http://127.0.0.1:41485/index.html` / `net::ERR_HTTP_RESPONSE_CODE_FAILURE` 的根因（自建 WebView 壳）已经不存在：工程是纯 UniApp 原生页面，源码和 App 构建产物中均无 `<web-view>`、`127.0.0.1`、`localhost`、`41485`。

---

## 一、本次已完成的修改

| 文件 | 修改 |
|---|---|
| `app/src/manifest.json` | `versionName` → `v0.2.0-test`，`versionCode` → `200`；权限只保留 `INTERNET`；`usesCleartextTraffic` → `false`；图标改为 5 个密度独立文件；新增 Android 自定义启动图（`androidStyle: default`，hdpi/xhdpi/xxhdpi） |
| `app/src/static/icon-*.png` | 新增 mdpi/hdpi/xhdpi/xxhdpi/xxxhdpi 图标（48/72/96/144/192） |
| `app/src/static/splash-*.png` | 新增 hdpi/xhdpi/xxhdpi 启动图（480×762 / 720×1242 / 1080×1882） |
| `app/src/api/request.js`、`app/vite.config.js` | 开发期局域网 HTTP 判断改为编译期常量 `__ALLOW_HTTP_DEV_API__`，生产构建（H5 生产包 / App 云打包）整段剔除，构建产物无 `localhost` / `127.0.0.1` |
| `app/src/components/shop-card/shop-card.vue` | 卡片事件由 `tap` 改为 `select`，修复点击店铺进入详情时 `id` 被原生事件对象覆盖（详情页报「店铺不存在或已下架」）的问题 |
| `app/src/pages/index/index.vue`、`app/src/pages/favorite/favorite.vue` | 改用 `@select="goDetail"`，并增加非字符串参数保护 |
| `app/src/utils/constants.js`、`app/package.json` | 版本统一为 `v0.2.0-test` / `0.2.0-test` |
| `README.md`、`docs/deploy.md`、`docs/deploy-free.md`、`docs/testing.md`、`docs/project-structure.md`、`docs/CHANGELOG.md` | 同步版本、权限、明文流量、启动页与验证记录 |

---

## 二、代码检查结果（对应任务第一部分）

| 检查项 | 结果 | 说明 |
|---|---|---|
| 1. 全局搜索 `web-view` / `127.0.0.1` / `localhost` / `41485` / `index.html` | 通过（App 产物 0 命中） | `app/src` 中仅 `request.js` 的开发期校验正则含 `localhost`/`127.0.0.1`，生产构建已剔除；`app/public/_redirects` 的 `index.html` 只用于 H5 托管；旧地址 `http://127.0.0.1:41485/index.html` 全局为 0 |
| 2. 禁止 `<web-view>` 加载调试地址或本地 index.html | 通过 | `app/src` 无 `<web-view>`；App 构建产物 `app-service.js` 无 `web-view` |
| 3. `pages.json` 第一页 | 通过 | `pages/index/index` |
| 4. `manifest.json` 的 appid / 版本 | 部分通过 | 版本 `v0.2.0-test` / `versionCode 200` 已配置；**appid 仍是占位值 `__UNI__000000`，需登录后重新获取** |
| 5. INTERNET 权限，无无关权限 | 通过 | 仅 `android.permission.INTERNET` |
| 6. API 地址放在配置文件，正式包 HTTPS | 通过（域名待替换） | `app/.env.production` 的 `VITE_API_BASE_URL` 为 HTTPS；当前是占位域名 `https://your-backend.onrender.com/api`，打包前必须替换为真实域名 |
| 7. 正式包不写入 127.0.0.1 / localhost / 41485 | 通过 | `app/dist/build/app/app-service.js` 与 `app-config.js` 命中数均为 0；`usesCleartextTraffic: false` 同时禁止明文 HTTP |
| 8. 接口失败读缓存；无缓存用内置示例 | 通过 | 无头浏览器实测：缓存 8 家 → 接口中断显示「离线缓存 · 最后同步」；清空缓存 + 接口中断显示 10 家「内置示例数据」 |
| 9. 列表 / 分类 / 搜索 / 详情 / 收藏原生页面 | 通过（H5 与 App 资源编译验证） | 20 项端到端断言全部通过；点击卡片进入详情的问题已修复；真机点击待安装 APK 后复测 |
| 10. 图标和启动页 | 通过 | 5 个密度图标与 3 个密度启动图均存在，并在 `manifest.json` 中配置 |

### 构建产物核对

```text
app/dist/build/app/app-service.js
web-view 0 · 127.0.0.1 0 · localhost 0 · 41485 0
内联接口：https://your-backend.onrender.com/api（仅占位地址，无本地地址）

app/dist/build/app/manifest.json
id: __UNI__000000
version: v0.2.0-test / 200
permissions: android.permission.INTERNET
usesCleartextTraffic: false
icons: static/icon-mdpi.png ... static/icon-xxxhdpi.png
splashscreen: androidStyle=default / hdpi, xhdpi, xxhdpi
```

---

## 三、打包前验证结果（对应任务第二部分）

| 验证项 | 结果 | 证据 |
|---|---|---|
| 运行到浏览器，首页正常 | 通过 | `npm run dev:h5` + 无头 Chromium，390×844 视口：8 家线上店铺，状态「线上数据 · 同步于 …」 |
| 分类筛选 | 通过 | 点击「面食」：仅显示「二食堂兰州拉面」 |
| 关键词搜索 | 通过 | 输入「豆浆」：仅显示「宿舍区早阳豆浆」 |
| 店铺详情 | 通过 | 点击卡片进入详情：名称、推荐菜、简介、标签正常；URL 带正确 `id` |
| 收藏 | 通过 | 详情页点击「收藏店铺」→「已收藏」；收藏页显示 1 家 |
| 设置页 | 通过 | 版本显示 `v0.2.0-test`，接口地址显示正确 |
| 断网缓存 / 无缓存示例 | 通过 | 缓存 8 家显示「离线缓存」；无缓存显示 10 家「内置示例数据」 |
| `/health` | 通过 | 本地 NestJS 返回 `{"status":"ok","service":"campus-food-map-server","version":"0.2.0-test",...}`；`/api/health` 仍返回统一结构 |
| `/api/shops` | 通过 | `code=0`，`total=8`，返回 8 家已上架店铺 |
| 是否使用原生插件 | 否 | `app-plus.modules` 为空，无需制作自定义调试基座 |
| 是否把 H5 产物当原生 App | 否 | `app/dist/build/app/` 为 App 资源（`app-service.js`、`app-config.js`、`manifest.json`），不含 `index.html`；H5 产物另在 `dist/build/h5/` |
| 是否存在旧地址 `http://127.0.0.1:41485/index.html` | 否 | 源码、文档、App 产物均为 0 命中 |
| 标准基座真机调试 | **未执行** | 当前环境没有 Android 真机、没有 DCloud 登录；HBuilderX 命令要求登录 |

### 浏览器验证 20 项断言

```text
首页加载 8 家 · 线上数据标识 · 版本显示 · 无「网页无法打开」/41485
分类筛选：面食 → 二食堂兰州拉面
关键词搜索：豆浆 → 宿舍区早阳豆浆
详情：图书馆轻食盒（推荐菜/简介/标签）→ 收藏成功
收藏页：1 家
设置页：v0.2.0-test、接口地址
断网：缓存 8 家 + 离线缓存提示；无缓存：10 家内置示例
DOM 无 web-view；URL 无 41485/index.html
接口请求：GET /api/shops?page=1&pageSize=100...、GET /api/categories、GET /api/shops/:id
无未捕获 JS 异常
SUMMARY 20 / 20
```

---

## 四、云打包执行记录

| 项目 | 内容 |
|---|---|
| 执行时间 | 2026-12-28 02:01:39（UTC+8） |
| 工具 | HBuilderX 5.39 Linux CLI（官方完整包） |
| 项目 | `/workspace/campus-food-map/app`，`cli project open` 导入成功 |
| 平台 | Android |
| 包名 | `com.campus.foodmap`（建议值，可按需修改） |
| 证书 | 公共测试证书（`--android.androidpacktype 1`） |
| 打包类型 | 正式测试包（未使用 `--iscustom`、未勾选自定义调试基座） |
| 实际结果 | `user not login`，未提交云端，未生成 APK |
| 本地发行命令 | `cli publish app --type appResource` → `Please Login in!`，同样被登录拦截 |
| APK 下载地址 | **无**（不提供虚构地址） |
| 构建时间 / 版本号 | 本次未产生构建；目标版本 `0.2.0` / `v0.2.0-test` / `versionCode 200` |

---

## 五、登录后如何完成云打包（按顺序执行）

### 1. 先替换线上 HTTPS 接口

```bash
cd /workspace/campus-food-map/app
# 将 your-backend.onrender.com 换成已部署好的 Render 服务域名
sed -i 's#https://your-backend.onrender.com/api#https://<你的线上域名>/api#' .env.production
cat .env.production
```

部署后先验证：

```bash
curl -sS https://<你的线上域名>/health
curl -sS 'https://<你的线上域名>/api/shops?page=1&pageSize=100'
```

### 2. 在 HBuilderX 中登录并获取真实 AppID

1. 打开 HBuilderX（App 开发版），登录 DCloud 账号。
2. 导入整个 `campus-food-map/app` 目录。
3. 打开 `app/src/manifest.json` → 基础配置 → 点击「重新获取 AppID」，把 `__UNI__000000` 替换为 DCloud 分配的真实 AppID。
4. 确认版本：应用版本名称 `v0.2.0-test`，应用版本号 `200`。

### 3. 图形界面云打包

1. 菜单：**发行 → 原生 App-云打包**。
2. 平台：**Android**；包名：`com.campus.foodmap`（或你的包名）。
3. 证书：**公共测试证书**。
4. 不勾选自定义调试基座，不选择网页打包。
5. 提交并等待返回下载地址（临时地址通常只能下载 5 次，请立即保存 APK）。
6. 下载后重命名为 `campus-food-map-v0.2.0-test.apk`。

### 4. 或使用 HBuilderX CLI

```bash
# 登录（不要将密码写入脚本或仓库）
cli user login --username <DCloud账号> --password <密码>

# 导入项目
cli project open --path /workspace/campus-food-map/app

# 公共测试证书、Android、正式测试包
cli pack --project /workspace/campus-food-map/app --platform android \
  --android.packagename com.campus.foodmap \
  --android.androidpacktype 1

# 查看状态（如未立即返回下载链接）
cli pack status --project /workspace/campus-food-map/app
```

成功时 CLI 会输出类似：

```text
项目 app [__UNI__xxxxxxx]的打包成功：
  类型: Android公共测试证书 下载地址: https://service.dcloud.net.cn/build/download/xxxx
```

> 该下载地址是临时地址，只能下载 5 次；下载后立即保存。

---

## 六、安装测试清单（待 APK 产出后逐项打勾）

> 安装前先卸载旧 0.1 / 旧壳 / 不同签名的测试包，避免签名冲突或仍打开旧壳。

| 序号 | 测试项 | 预期 | 结果 |
|---|---|---|---|
| 1 | 启动页 | 显示暖纸白背景 + 居中碗图标启动图，随后进入首页 | ☐ |
| 2 | 首页店铺列表 | 线上可访问时显示 8 家已上架店铺，顶部状态「线上数据 · 同步于 …」 | ☐ |
| 3 | 分类筛选 | 点击「面食」仅显示兰州拉面；点「全部」恢复 | ☐ |
| 4 | 关键词搜索 | 输入「豆浆」仅显示宿舍区早阳豆浆；清空恢复 | ☐ |
| 5 | 店铺详情 | 点击任意卡片进入详情，名称/推荐菜/简介/标签/收藏按钮正常 | ☐ |
| 6 | 收藏 | 详情页或卡片心形收藏成功；「我的收藏」页显示对应店铺；取消收藏后移除 | ☐ |
| 7 | 断网缓存 | 先在线同步一次 → 开飞行模式 → 重进/刷新：显示「离线缓存 · 最后同步 …」，8 家可浏览 | ☐ |
| 8 | 无缓存示例 | 清除应用数据 + 断网启动：显示 10 家「内置示例数据 · 尚未连接线上」 | ☐ |
| 9 | 接口请求 | 抓包或后端日志可见 `GET /api/shops`、`GET /api/categories` 走 HTTPS 线上域名 | ☐ |
| 10 | 「网页无法打开」 | 全程不出现 | ☐ |
| 11 | `127.0.0.1` | 地址/日志/界面均不出现，不出现 `127.0.0.1:41485/index.html` | ☐ |
| 12 | 版本与设置页 | 设置页显示 `v0.2.0-test`；接口地址为线上 HTTPS 域名 | ☐ |
| 13 | 随机推荐 | 「今天吃什么」从当前筛选结果抽取，可跳转详情 | ☐ |
| 14 | 重启保留 | 杀进程重启后店铺缓存、收藏、接口地址保留 | ☐ |

---

## 七、异常处理说明（对应任务第五部分）

- 如果安装后仍出现 `net::ERR_HTTP_RESPONSE_CODE_FAILURE` 或 `127.0.0.1/index.html`：
  1. 先确认安装包不是旧壳 APK：卸载旧应用，核对 APK 签名/包名与构建时间；
  2. 当前仓库不存在 `app/android/`、不存在本地 HTTP 服务、不存在 `<web-view>`；
  3. App 产物内无 `localhost` / `127.0.0.1` / `41485`，`usesCleartextTraffic: false`；
  4. 若仍复现，请提供 APK 内 `assets/apps/__UNI__*/www/app-service.js` 与 `AndroidManifest.xml`，在本报告基础上继续定位。
- 若一直显示「内置示例数据」：先检查 `https://<线上域名>/health` 是否可访问、APK 是否在替换 `.env.production` 之后重新打包、后端 CORS 是否允许；接口失败属于预期回退，不会白屏。

---

## 八、遗留事项

1. **DCloud 登录**：必须由账号持有人在 HBuilderX 登录（或使用 `cli user login`）。
2. **真实 AppID**：登录后在 HBuilderX 中重新获取，替换 `__UNI__000000`。
3. **真实 HTTPS API 域名**：替换 `.env.production` 占位地址并先验证 `/health`、`/api/shops`。
4. **真机验证**：标准基座真机调试与安装后 14 项清单需在 Android 真机完成。
