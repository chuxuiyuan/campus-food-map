# 校园食集（Campus Eats） · v0.3.0 升级部署与线上测试记录

> 执行时间：2026-12-28 05:00–05:20（UTC+8）
> 目标版本：`0.3.0`（`/health` 返回 `version: "0.3.0"`；UniApp `versionName: v0.3.0` / `versionCode: 300`）
> 平台沿用 v0.2：GitHub → Supabase PostgreSQL → Railway（NestJS）→ Cloudflare Pages（管理后台 / H5）→ HBuilderX 云打包 APK

## 一、线上地址与版本

| 模块 | 地址 | 版本 / 说明 |
|---|---|---|
| 后端 API | <https://campus-food-map-api-production.up.railway.app> | `/health` → `{"status":"ok","service":"campus-food-map-server","version":"0.3.0"}` |
| 管理后台 | <https://campus-food-map-admin.pages.dev> | v0.3.0，含「店铺审核」「榜单管理」 |
| 用户端 H5 | <https://campus-food-map-h5.pages.dev> | v0.3.0，含首页校园榜单、榜单列表、榜单详情 |
| 数据库 | Supabase（ref `ewuemofxypdocauxgusx`） | 已执行 v0.3.0 正式迁移 SQL |
| Android APK | `release/campus-food-map-v0.3.0.apk` | 云端证书打包成功，36 MB |

## 二、部署执行记录

### 1. GitHub

- 提交：`f0b77df feat: v0.3.0 店铺后台审核与榜单管理系统`，已推送 `main`。
- 未提交：本机符号链接 `app/static -> src/static`（仅本机 HBuilderX 打包用）与 `release/`（APK 交付物）。

### 2. Supabase 数据库迁移

- 迁移前核对：6 张表存在；`shops` 8 家全部 `published`；`rankings` / `ranking_items` 为 v0.2 预留结构（含旧列 `type / cover_url / published_at`，0 条数据）。
- 执行文件：`server/sql/migrations/20261228_v0_3_0_shop_review_and_rankings.sql`（通过 Supabase Management API 对生产项目执行；随后重复执行一次验证幂等）。
- 迁移后核对：
  - `shops` 新增 `review_note`、`reviewed_at`、`reviewed_by`，约束 `fk_shops_reviewed_by`、`shops_status_check`（含 `rejected`）；
  - `rankings` 列为 `id / title / cover_image / description / status / sort / created_at / updated_at`，约束 `rankings_status_check`，索引 `idx_rankings_status_sort`；
  - `ranking_items` 新增 `updated_at`、约束 `uq_ranking_shop (ranking_id, shop_id)`、索引 `idx_ranking_items_ranking_sort`；
  - 历史 8 家 `published` 店铺保持上架；未插入管理员账号或密码。

### 3. Railway 后端

```bash
cd server && npm run build
RAILWAY_API_TOKEN=<account token> railway up --service campus-food-map-api --detach
```

- 部署 ID：`38b60dcf-bacd-46eb-83c8-bd956cb02fad`，约 45 秒后 `/health` 由 `0.2.0-test` 切换为 `0.3.0`（滚动重启期间出现过一次 502）。
- 冒烟：`GET /api/rankings?page=1&pageSize=10` → `{"code":0,...,"total":0}`；未带 Token 访问 `/api/admin/shops?status=pending` → 401；管理员登录与 `/api/admin/dashboard` 返回新字段（`rejected / rankingTotal / publishedRankings`）。
- 环境变量未新增；`synchronize` 仍为 `false`，生产 Swagger 保持关闭。

### 4. Cloudflare Pages

```bash
# 管理后台：带线上接口地址重新构建（否则 baseURL 回退为 /api）
cd admin && VITE_API_BASE_URL=https://campus-food-map-api-production.up.railway.app/api npm run build
wrangler pages deploy admin/dist --project-name campus-food-map-admin --branch main --commit-dirty=true
# → https://fd975e8c.campus-food-map-admin.pages.dev（生产别名 campus-food-map-admin.pages.dev）

# H5：读取 app/.env.production（Railway HTTPS），重新构建并部署
cd app && npm run build:h5
wrangler pages deploy app/dist/build/h5 --project-name campus-food-map-h5 --branch main --commit-dirty=true
# → https://39842bcc.campus-food-map-h5.pages.dev（生产别名 campus-food-map-h5.pages.dev）
```

- `admin/dist` 中已内联 `https://campus-food-map-api-production.up.railway.app/api`；产物含 `_redirects`。
- `app/dist/build/h5` 中已内联同一 HTTPS 地址；`127.0.0.1` / `localhost` / `41485` 命中 0；`web-view` 仅 UniApp 运行时组件名清单 1 处，`index.html` 仅 `_redirects` 1 处。

## 三、线上测试结果

### 1. 线上接口验收：36/36 通过

脚本：`v03-test.mjs`（`API_BASE=https://…/api`、使用生产管理员账号、数据库断言走 Supabase Session pooler）。

| 分组 | 通过 | 覆盖内容 |
|---|---|---|
| 店铺审核 | 14/14 | 未登录审核接口 401；新增固定 `pending`（传 `status` 400）；待审核店铺不在公开列表 / 详情；`?status=pending` 筛选与详情完整信息；驳回原因未填 / 空白 / 超长 400 且状态不变；驳回记录原因 / 时间 / 审核人且公开不可见；已驳回编辑回 `pending` 并清空审核信息；`resubmit` 幂等；`approve` 记录信息并公开、重复通过 400；已上架编辑回 `pending` 并隐藏；`offline` 隐藏且需 `resubmit` 才能再 `approve`；榜单仅能添加 `published` 店铺；概览字段正确 |
| 榜单管理 | 20/20 | 管理接口未登录 401；新建校验与默认值；新建直接 `published` 400；编辑；管理列表筛选 / 搜索 / 分页 / `itemCount`；添加不存在店铺 404、未上架 400、成功、重复 400；修改理由与排序、越界 404；三种批量排序写法；草稿公开隐藏；无店铺发布 400；含下架店铺发布 400；发布成功公开可见；公开列表排序 / 分页 / `sortBy`；公开详情字段与按 `sort` 顺序；下线 404 再发布恢复；删除榜单级联条目；删除店铺级联条目 |
| 全局检查 | 2/2 | `/health` 为 `0.3.0`；公开接口只含 `published`、管理响应不含敏感字段 |

- 测试数据全部清理；接口响应统一 `{ code, message, data }`，错误 `code = HTTP 状态码`、`data = null`。

### 2. 线上管理后台 UI：18/18 通过

脚本：`online_v03_admin_ui.py`（1440×950，访问 `https://campus-food-map-admin.pages.dev`，生产管理员账号）。

- 概览 6 卡（待审核 / 榜单统计 / 导航入口）→ 店铺审核页 Tab 计数与列表 → 查看完整信息抽屉 → 通过确认弹窗展示完整信息并公开 → 已上架编辑提示「修改后需重新审核」→ 驳回必填校验与已驳回列表显示原因 → 已驳回编辑提示「修改后将重新提交审核」并清空原因回 `pending` → 再次通过 → 下架 / 重新提交 / 删除二次确认 → 榜单空态 → 新建榜单（封面上传到线上 `/api/upload`）→ 状态筛选 / 标题搜索 / 重置 → 榜单详情添加店铺（下拉仅 8 家已上架店铺，动态读取线上店铺名）→ 上移 / 下移 → 修改推荐理由 → 发布前检查三项通过并发布，公开接口可见 → 下线 / 再发布 / 删除二次确认 → 空草稿发布前检查未通过（确认按钮禁用）并删除 → 全流程控制台错误 0、页面异常 0、失败接口请求 0。
- 说明：线上 8 家店铺名称与本地示例不同（茉莉妃、一亩麦甜、蜀风暴麻辣烫、擂神土砵饭、KBK酷堡王、小碗菜、鸡汤饭、兰州拉面），测试脚本改为动态读取已上架店铺，未改动应用代码。

### 3. 线上 H5 UI：14/14 通过

脚本：`online_v03_h5_ui.py`（390×844 移动触摸，访问 `https://campus-food-map-h5.pages.dev`，断网通过拦截 Railway 请求模拟），测试前通过线上接口创建 11 个已发布榜单（含 1 个封面）与 1 个草稿、1 个下线榜单。

- 首页热门 3 / 最新 3 / 全部榜单入口 + 8 张线上店铺卡片 → 热门卡片进详情并返回 → 榜单入口进列表（首屏 10 条、共 11 个、首卡封面 / 次卡占位）→ CDP 触摸上滑加载第 2 页（11 条、已经到底啦）→ CDP 下拉手势触发第一页刷新 → 榜单详情字段与店铺顺序（茉莉妃 / 一亩麦甜 / 蜀风暴麻辣烫，含推荐理由、分类、位置、价格、评分）→ 点击店铺进店铺详情，收藏切换正常并返回榜单详情 → 断网列表读缓存 + toast「榜单加载失败，已显示缓存」→ 断网详情读缓存并显示「离线缓存」→ 断网无缓存详情空态 → 清空缓存断网首页示例店铺 + 榜单空态、列表空态 → 恢复联网重新同步 → DOM 无 `web-view` / `iframe` / `127.0.0.1` / `localhost` / `41485` / `index.html` → 控制台与页面错误 0。

### 4. 线上数据状态（测试后）

| 项目 | 数量 |
|---|---|
| 店铺 | 8 家，全部 `published`（无 pending / rejected / offline） |
| 榜单 | 3 条 `published` 示例榜单（保留用于线上演示）：`本周校园人气榜`（3 家）、`夜宵解馋榜`（2 家）、`轻食健康榜`（2 家） |
| 榜单条目 | 7 条（引用线上真实已上架店铺） |
| 已清理 | 8 条「线上榜单纯粹测试-XX」分页测试榜单、草稿 / 下线测试榜单、UI 测试店铺与测试榜单 |

> 保留的 3 条榜单使线上首页与 H5 榜单页直接可见热门 / 最新 / 列表效果；如不需要，可在管理后台「榜单管理」中下线或删除。

## 四、Android APK 云打包

- 账号：DCloud `3359863967@qq.com`（已完成手机号验证），`cli user info` 返回已登录账号。
- 项目：`/workspace/campus-food-map/app`，AppID `__UNI__EE3DA10`，版本 `v0.3.0` / `versionCode 300`。
- 命令（HBuilderX 5.39 Linux CLI，云端证书）：

```bash
export LD_LIBRARY_PATH=/opt/HBuilderX
xvfb-run -a /opt/HBuilderX/cli pack \
  --project /workspace/campus-food-map/app \
  --platform android \
  --android.packagename com.campus.foodmap \
  --android.androidpacktype 3 \
  --ignoreWarnings true
```

- 结果：项目编译成功 → 提交云端 → 状态 `Being prepared` → `Packing` → `packaging success`（05:14:54 提交，05:17:47 完成）。
- 证书类型输出：`Android Cloud Certificate`。
- 安装包：`/workspace/campus-food-map/release/campus-food-map-v0.3.0.apk`（36 MB，SHA-256 `a419e55f5749a6d8fa639f59846cb65d9e2db24e8101694fa0f8007e4f329065`）。
- 包内核对：

| 检查项 | 结果 |
|---|---|
| `assets/apps/__UNI__EE3DA10/www/manifest.json` | `version.name = v0.3.0`，`version.code = 300`，`id = __UNI__EE3DA10` |
| `app-service.js` 内联接口 | `https://campus-food-map-api-production.up.railway.app/api` 出现 2 次 |
| 调试地址扫描（包内应用资源） | `127.0.0.1` 0、`localhost` 0、`41485` 0、`web-view` 0、`index.html` 0 |
| 签名 | `META-INF/CERT.RSA` / `CERT.SF` / `MANIFEST.MF` 存在（云端证书签名） |
| 权限与明文流量配置 | 仅 `android.permission.INTERNET`；`usesCleartextTraffic: false`（`manifest` 源配置） |

- 未执行项：沙箱环境无 Android 真机 / 模拟器，**未进行真机安装与运行验收**；需在手机安装 `release/campus-food-map-v0.3.0.apk` 后按 `docs/deploy-free.md` 第十一节第 5 步与 `docs/testing.md` 清单复测（首页校园榜单、榜单列表 / 详情、店铺列表、断网缓存、无缓存示例、收藏）。安装前先卸载旧版 v0.2 APK（签名不同）。

## 五、遗留问题与说明

1. **v0.2 发现的问题**：升级过程中未发现 v0.2 遗留缺陷；线上 8 家店铺、分类与登录均正常。
2. **v0.3 本地阶段修复的真实缺陷**（已在部署前修复并回归）：
   - 榜单详情页首次进入因 `loading` 守卫一直停在「正在加载榜单…」；
   - H5 实际滚动容器为 `document.body` 导致 `onReachBottom` 不触发上拉加载；
   - 榜单详情断网时来源误显示「线上数据」而非「离线缓存」。
3. **上传目录持久性**：Railway 实例文件系统非持久化，榜单封面等上传图片在重新部署后可能丢失；当前「本周校园人气榜」封面为测试上传图片，若失效可重新上传或在后台移除封面（前端会显示占位）。
4. **APK 下载链接**：DCloud CLI 返回的下载链接为临时地址（限次数下载），已下载保存到仓库工作区 `release/campus-food-map-v0.3.0.apk`，后续请以该本地文件为准。
5. **未完成功能**：用户端评价 / 投票 / 举报、多管理员与细粒度权限、榜单封面图床持久化（Supabase Storage）仍不在 v0.3.0 范围内。
