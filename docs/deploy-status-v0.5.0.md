# 校园食集（Campus Eats） · v0.5.0 升级部署与测试记录

> 记录时间：2026-12-28
> 线上地址：管理后台 <https://campus-food-map-admin.pages.dev>、用户端 H5 <https://campus-food-map-h5.pages.dev>、后端 API <https://campus-food-map-api-production.up.railway.app>（健康检查 `/health`）、数据库 Supabase
> 本次变更：用户端上传店铺（`shops.source` / `shops.submitter_device_id`）、首页「店铺目录」分类栏横向滑动断层修复、首页榜单入口横向滑动卡片

## 一、部署顺序与结果

| 步骤 | 操作 | 结果 |
|---|---|---|
| 1 | Supabase 执行 `server/sql/migrations/20261228_v0_5_0_user_submit_shops.sql` | ✅ 连续执行两次验证幂等；`shops` 新增 `source` / `submitter_device_id`，3 个索引 `idx_shops_source_status_created` / `idx_shops_submitter_created` / `idx_shops_pending_priority` 就位 |
| 2 | Railway 重新部署后端（`railway up --service campus-food-map-api`） | ✅ `/health` 返回 `"version":"0.5.0"` |
| 3 | 以线上接口地址重建管理后台并部署 Cloudflare Pages | ✅ 产物含 `campus-food-map-api-production.up.railway.app`，无回环地址 |
| 4 | 重建 H5 并部署 Cloudflare Pages | ✅ 线上产物 `assets/index-BCb8bBry.js` 与本地一致；无 `127.0.0.1` / `localhost` / `41485`；`web-view` 仅出现在 UniApp 运行时组件清单中 |
| 5 | 线上接口 / 管理后台 / H5 测试 | ✅ 全部通过（见下） |
| 6 | Android 云打包（云端证书） | ✅ 见第五节 |

线上迁移核对：

```text
source | status   | count
admin  | published| 8            -- 既有店铺全部保持 admin，测试数据已清理
```

索引核对：`idx_shops_category`、`idx_shops_created_at`、`idx_shops_pending_priority`、`idx_shops_source_status_created`、`idx_shops_status_category`、`idx_shops_submitter_created`、`shops_pkey`。

## 二、本地测试（迁移 + 构建 + 全量验收）

- 本地 PostgreSQL 16 执行 v0.5.0 迁移，连续两次验证幂等；`server` / `admin` / `app` 构建通过
- 接口验收 **29/29**：用户提交店铺 10 项、公开隔离与审核 9 项、管理端来源 7 项、全局检查 3 项
- 管理后台 UI 端到端 **8/8**：来源列与来源筛选、审核页来源与用户提交优先、详情面板来源与脱敏设备、下架 / 删除二次确认、1440 宽无横向溢出
- H5 端到端 **21/21**：分类栏滑动与独立胶囊背景、文字不脱离背景、左右两端不裁切、「共 X 家」联动、选中项自动滚动、榜单横向滑动与进入详情、上传店铺提交与待审核记录、断网回退缓存
- 控制台与页面错误 0

## 三、线上接口验收（29/29 通过）

| 分组 | 用例 | 结果 |
|---|---|---|
| 用户提交店铺 | 提交成功固定 `pending` / `source=user`；缺 `deviceId` / 非法 `deviceId` / 缺名称 / 缺分类 / 缺位置 → 400；传 `status` / `rating` / `source` 多余字段 → 400；不存在分类 → 400；同设备 10 分钟超过 5 次 → 429 | 10/10 ✅ |
| 公开隔离与审核 | `pending` 不出现在公开列表、公开详情 404；驳回空原因 400；`rejected` 不出现在公开接口且驳回原因经「我的提交记录」返回；审核通过后进入公开接口；编辑后回到 `pending` 并隐藏；下架后隐藏；榜单不能添加 `pending` 店铺；已发布榜单条目正常 | 9/9 ✅ |
| 管理端来源 | 列表返回 `source` 与脱敏 `submitterDeviceId`；`source=user` 筛选只返回用户提交；待审核列表用户提交排在最前 | 7/7 ✅ |
| 全局检查 | 用户端源码无 `web-view`；无 `127.0.0.1` / `localhost` / `41485`；公开详情不泄露 `deviceId` / `submitterDeviceId` / `reviewNote` / `source` | 3/3 ✅ |

## 四、线上 UI 验收

### 管理后台（8/8 通过，控制台与页面错误 0）

- 店铺管理页「来源」列正确区分「用户提交 / 管理员」，来源筛选仅显示用户提交的店铺，重置筛选恢复全部来源
- 审核页「来源」列正常，待审核列表中用户端提交的店铺排在管理员店铺之前
- 店铺详情面板展示「提交来源」与「提交设备」，设备标识脱敏为「首 4 + `****` + 末 4」，不返回原始值
- 下架与删除均弹出二次确认；取消下架后状态保持 `published`；确认删除后店铺被移除
- 1440 宽度下无横向溢出

### 用户端 H5（21/21 通过，页面错误 0）

- 分类栏：`scroll-view` 横向滚动、内部 `inline-flex`、每项独立渲染、未选中项背景透明、选中项独立胶囊背景
- 线上分类实际为 `['全部', '快餐', '面食', '小吃', '奶茶甜点', '烧烤', '早餐', '夜宵', '其他', '汉堡披萨']`，「夜宵 / 其他 / 汉堡披萨」等文字均位于自身项内，未脱离背景；左右两端文字不被裁切
- 「共 X 家」随分类切换联动（`共 8 家` → 快餐 `共 1 家`）；切换分类后选中项自动滚动到可视区域
- 榜单入口横向滑动卡片可左右滑动，点击进入榜单详情页
- 上传店铺：首页「上传店铺」入口 → 表单（含分类、位置、价格、营业时间、简介、图片）→ 提交提示「提交成功，等待审核」→ 「我的提交」显示待审核 → 提交后状态为 `pending` 且不出现在公开接口 → 用户端首页不显示该店铺
- 断网时首页回退「离线缓存」提示与本地数据，恢复网络后回到「线上数据」

> 说明：线上 H5 记录的 1 条 console 错误 `Failed to load resource: net::ERR_FAILED` 来自「断网回退」用例主动 abort 接口请求，属于预期行为。

### 测试数据清理

线上测试结束后：`shops` 仅保留 8 家 `published`（`source=admin`）、`rankings` 保留 3 条既有榜单、`reviews=0`、`votes=0`。

## 五、Android APK 云打包

- 打包方式：DCloud 云端证书（`--android.androidpacktype 3`）；无界面环境需先 `xvfb-run -a /opt/HBuilderX/cli open` 启动 HBuilderX，否则 CLI 报「未检测到已打开的HBuilder」
- 产物：`release/campus-food-map-v0.5.0.apk`（36 MB），SHA-256 `f5b5b888ed142abb849bf65056007c3f26c739fead9af17e10c4809841e8a0af`

包内核对：

| 项目 | 结果 |
|---|---|
| 应用 ID / 包名 | `__UNI__EE3DA10` / `com.campus.foodmap` |
| 版本 | `versionName v0.5.0` / `versionCode 500`（`targetSdkVersion 34`、`minSdkVersion 23`） |
| 接口地址 | 内联 `https://campus-food-map-api-production.up.railway.app/api`（HTTPS） |
| 功能文案 | 包内含「上传店铺」「提交成功，等待审核」「我的提交」等 v0.5.0 特性文案 |
| 明文流量 | `usesCleartextTraffic=false`（仅允许 HTTPS） |
| 禁用项扫描 | 包内无 `127.0.0.1` / `localhost` / `41485` / `index.html`；`web-view` 仅出现在 UniApp 运行时组件库（`uni-app-view.umd.js`）与样式表（`app.css`）的组件定义中，页面源码未使用 |
| 权限 | 与 v0.3.0 产物一致（`INTERNET`、`ACCESS_NETWORK_STATE` 及 uni 运行时自带媒体读取权限），未新增权限 |

> 未做真机安装验收（沙箱无 Android 设备）。安装前请先卸载旧版（签名不同），安装后重点验收：首页分类栏左右滑动与选中胶囊背景、上传店铺提交与待审核状态、榜单横向滑动、断网缓存回退、设置页显示 `v0.5.0`。
