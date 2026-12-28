# 校园食集（Campus Eats） · v0.4.0 升级部署与线上测试记录

> 执行时间：2026-12-28 08:10 起（UTC+8）
> 目标版本：`0.4.0`（`/health` 返回 `version: "0.4.0"`；UniApp `versionName: v0.4.0` / `versionCode: 400`）
> 平台沿用 v0.3：GitHub → Supabase PostgreSQL → Railway（NestJS）→ Cloudflare Pages（管理后台 / H5）→ HBuilderX 云打包 APK
> 本版本新增：评价（reviews）与投票（votes）模块

## 一、线上地址与版本

| 模块 | 地址 | 版本 / 说明 |
|---|---|---|
| 后端 API | <https://campus-food-map-api-production.up.railway.app> | `/health` → `{"status":"ok","service":"campus-food-map-server","version":"0.4.0"}` |
| 管理后台 | <https://campus-food-map-admin.pages.dev> | v0.4.0，新增「评价与投票」页与概览社区统计 |
| 用户端 H5 | <https://campus-food-map-h5.pages.dev> | v0.4.0，店铺详情内嵌人气投票与同学评价 |
| 数据库 | Supabase（ref `ewuemofxypdocauxgusx`） | 已执行 v0.4.0 正式迁移 SQL，共 8 张业务表 |
| Android APK | `release/campus-food-map-v0.4.0.apk` | 云端证书打包（见第四节） |

## 二、部署执行记录

### 1. GitHub

- 提交：`b187395 feat: v0.4.0 评价与投票模块（后端评价投票接口 + 管理后台评价与投票页 + 用户端详情页评价投票 + 迁移 SQL 与文档）`，已推送 `main`。
- 未提交：本机符号链接 `app/static -> src/static`（仅本机 HBuilderX 打包用）与 `release/`（APK 交付物）。
- 线上测试阶段发现并修复的小优化（评价区头部副标题在加载中/失败时不再误显示「还没有评价，来写第一条吧」）随文档提交一并推送。

### 2. Supabase 数据库迁移

- 迁移前核对：6 张表（`admins / categories / shops / dishes / rankings / ranking_items`）；8 家店铺全部 `published`；3 条示例榜单（7 条榜单条目）；无 `reviews` / `votes`。
- 执行文件：`server/sql/migrations/20261228_v0_4_0_reviews_and_votes.sql`（通过 Supabase Management API 对生产项目执行；随后重复执行一次验证幂等，两次均无错误）。
- 迁移后核对：
  - 新增表 `reviews`（11 列：`id / shop_id / device_id / nickname / rating / content / status / reply / replied_at / created_at / updated_at`）、`votes`（5 列：`id / shop_id / device_id / vote_date / created_at`）；
  - 约束：`reviews_pkey`、`reviews_rating_check (1..5)`、`reviews_status_check (published,hidden)`、`reviews_shop_id_fkey (ON DELETE CASCADE)`；`votes_pkey`、`votes_shop_id_fkey (ON DELETE CASCADE)`、`uq_vote_shop_device_date UNIQUE (shop_id, device_id, vote_date)`；
  - 索引：`idx_reviews_shop_status_created`、`idx_reviews_status_created`、`idx_reviews_device_shop`、`idx_votes_shop_date`、`idx_votes_date`；
  - 触发器 `trg_reviews_updated_at` 存在；
  - Supabase RLS 加固：`reviews` / `votes` 均 `relrowsecurity = true` 且 `anon / authenticated` 权限已回收；
  - 既有数据保持不变：8 家 `published` 店铺、3 条榜单、7 条榜单条目；`reviews = 0`、`votes = 0`。

### 3. Railway 后端

```bash
cd server && npm run build
RAILWAY_API_TOKEN=<account token> railway up --service campus-food-map-api --detach --yes
```

- 部署 ID：`dbc46bc3-d181-456e-80d4-372d3fe1b8a8`，约 35 秒后 `/health` 由 `0.3.0` 切换为 `0.4.0`（滚动重启期间出现过一次 502）。
- 冒烟：
  - `GET /api/admin/reviews` / `GET /api/admin/votes/stats` 未带 Token → 401；
  - 管理员登录成功；`GET /api/admin/dashboard` 返回 `reviewTotal / hiddenReviews / voteTotal`；
  - `GET /api/admin/votes/stats` 返回 8 家店铺排名（`rank 1..8`，全 0 票按 `shopId` 升序）；
  - 公开店铺 `id=1` 不存在（线上历史店铺 ID 为 3、15–21），`GET /api/shops/1/reviews` 正确返回 404「店铺不存在或已下架」。
- 环境变量未新增；`synchronize` 仍为 `false`，生产 Swagger 保持关闭。

### 4. Cloudflare Pages

```bash
# 管理后台：带线上接口地址重新构建（否则 baseURL 回退为 /api）
cd admin && VITE_API_BASE_URL=https://campus-food-map-api-production.up.railway.app/api npm run build
wrangler pages deploy admin/dist --project-name campus-food-map-admin --branch main --commit-dirty=true
# → https://53826d01.campus-food-map-admin.pages.dev（生产别名 campus-food-map-admin.pages.dev）

# H5：读取 app/.env.production（Railway HTTPS），重新构建并部署
cd app && npm run build:h5
wrangler pages deploy app/dist/build/h5 --project-name campus-food-map-h5 --branch main --commit-dirty=true
# → 首次 https://a6ffdf63.campus-food-map-h5.pages.dev；修复评价区副标题后重建再部署 → https://2f4efaeb.campus-food-map-h5.pages.dev（生产别名 campus-food-map-h5.pages.dev）
```

- `admin/dist` 中已内联 `https://campus-food-map-api-production.up.railway.app/api`，拆分出 `Community-*.js` 页面块；产物含 `_redirects`；`localhost` 仅出现在框架/Axios 内部代码中。
- `app/dist/build/h5` 中已内联同一 HTTPS 地址；`127.0.0.1` / `localhost` / `41485` 命中 0；`web-view` 仅 UniApp 运行时组件名清单 1 处。
- 线上校验：`https://campus-food-map-admin.pages.dev` 入口脚本 `assets/index-BB2psbrL.js` 与本地构建一致；`https://campus-food-map-h5.pages.dev` 入口脚本最终为 `assets/index-xLQ36Bph.js`，与本地构建一致。

## 三、线上测试结果

### 1. 线上接口验收：29/29 通过

脚本：`v04-test.mjs`（`API_BASE=https://…/api`、使用生产管理员账号、数据库断言走 Supabase Session pooler；测试自建店铺 / 评价 / 投票并在结束时清理）。

| 分组 | 通过 | 覆盖内容 |
|---|---|---|
| 店铺评价 | 16/16 | 未登录访问评价管理 / 投票统计 401；未上架 / 不存在店铺的公开评价与投票接口 404；提交参数校验（`deviceId` 缺失 / 过短 / 非法字符、`rating` 0/6/3.5/非数字 / 缺失、`content` 空 / 空白 / 301 字 / 缺失、`nickname` 21 字、多余字段 `status`、分页 `pageSize=101` / `page=0`）且不产生评价；提交成功返回公开字段（无 `deviceId / status`）、数据库默认 `published`、空白昵称回落「匿名同学」；同设备同店同日重复评价 400（提示「今天已经评价过这家店铺了，明天再来吧」）；公开列表只含 `published`、时间倒序、分页与 `averageRating` 统计；隐藏 / 恢复后公开列表与统计同步变化、管理端可按状态筛选；管理列表按评分 / 关键词 / 店铺筛选、`deviceId` 脱敏（首 4 + `****` + 末 4）且无敏感字段；回复保存 / 更新 / 清空（`repliedAt` 置空）、公开列表展示回复、超长与不存在校验；店铺下架后公开评价 / 投票接口 404，重新审核通过后恢复；删除评价及再次删除 404；公开店铺列表 / 详情返回 `reviewCount / reviewAvg`；删除店铺级联清理评价；评价内容按纯文本保存与返回；分页越界返回空列表且 `total` 不变；响应不含 `password / jwtSecret / stack` 等敏感信息 |
| 人气投票 | 10/10 | 投票参数校验（`deviceId` 缺失 / 过短 / 含空格 / 多余字段、`DELETE` 缺 `deviceId`）400；首次投票返回 `voteCount / todayVoteCount / hasVotedToday`，数据库 `vote_date` 为 Asia/Shanghai 今日；公开详情带不同 `deviceId` 时 `hasVotedToday` 正确，未传或非法 `deviceId` 省略该字段；同设备同店同日重复投票 400 且提示明确，不同设备、不同店铺可分别投票；公开列表与详情票数一致；取消今日投票计数回退、`hasVotedToday=false`、未投时再次取消 404；取消后可重投且唯一约束保证仅 1 条；并发重复投票一个成功一个 400；管理投票统计计数、排序、`rank`、`keyword` 只过滤列表且不影响全站汇总；删除店铺级联删除投票记录 |
| 全局检查 | 3/3 | `/health` 根路径与 `/api/health` 版本均为 `0.4.0`；数据概览 `reviewTotal / hiddenReviews / voteTotal` 与数据库一致；公开接口仅返回 `published`、管理响应不含敏感字段、`reviews / votes` 表与 `uq_vote_shop_device_date` / `reviews_rating_check` / `reviews_status_check` 约束存在 |

- 测试数据全部清理；测试后线上数据库：8 家 `published` 店铺、3 条榜单、`reviews = 0`、`votes = 0`。

### 2. 线上管理后台 UI：9/9 通过

脚本：`v04_admin_ui.py`（1440×950，访问 `https://campus-food-map-admin.pages.dev`，生产管理员账号；测试店铺动态取线上已上架店铺：茉莉妃 `id=21`、一亩麦甜 `id=20`）。

- 数据概览显示评价总数 / 已隐藏评价 / 累计投票与「评价与投票」入口 → 进入评价与投票页：Tab 计数与评价列表字段（店铺 / 评分 / 昵称 / 脱敏设备 / 状态，原始设备标识不出现）→ 状态筛选（已隐藏空态）、评分筛选（2 星）、关键词搜索与重置 → 回复评价（弹窗引用原评价与昵称、保存后列表展示且接口 `reply / repliedAt` 已保存、再次编辑清空后接口同步重置）→ 隐藏 / 恢复（状态标签、Tab 计数、公开接口隐藏、已隐藏筛选可见、恢复后重新公开）→ 删除评价二次确认（取消保留 / 确认删除，列表与接口同步）→ 投票统计 Tab（三张汇总卡与接口一致、首位店铺排名「01」、8 家店铺列表、关键词搜索、空态）→ 1440 宽无横向滚动、表格无溢出 → 全流程控制台错误 0、页面异常 0、失败接口请求 0。
- 截图：`ui-shots-v04/`（概览社区面板、评价列表、已隐藏筛选、删除确认、投票统计、布局检查）。

### 3. 线上 H5 UI：11/11 通过

脚本：`online_v04_h5_ui.py`（390×844 移动触摸，访问 `https://campus-food-map-h5.pages.dev`，断网通过拦截线上 Railway 请求模拟；测试前通过线上接口创建种子评价 + 店家回复 + 种子投票，结束时清理）。

- 店铺详情展示人气投票（今日 1 / 累计 1）与同学评价（平均 5.0 分 · 共 1 条评价、种子评价与店家回复）→ 点击「为这家店投票」：票数 2 / 2、按钮变「今日已投 · 取消投票」、刷新后保持 → 点击取消：票数回落 1 / 1、按钮恢复、刷新后保持 → 空内容 / 仅空白提交提示「请填写评价内容」且不生成评价 → 选择 4 星、填写昵称与内容提交：提示「评价已提交」，列表 2 条、平均 4.5 分 · 共 2 条评价、计数清零、昵称保留、刷新后保持 → 同设备再次提交提示「今天已经评价过这家店铺了，明天再来吧」且列表不变 → 断网刷新：详情 / 票数 / 评价读缓存并提示「评价加载失败，已显示缓存」、显示「当前显示离线缓存（时间 同步）」、页面不空白 → 清除评价缓存断网重载：显示「评价加载失败，请检查网络后重试」与「重新加载」按钮 → 恢复联网点击「重新加载」：评价列表与均分恢复 → 离线访问无缓存店铺：空态「店铺不存在或已下架」、页面不空白 → 全局 DOM 无 `web-view / iframe / 127.0.0.1 / localhost / 41485 / index.html`，控制台与页面错误 0。
- 首轮线上运行发现并修复的真实体验问题：刷新后评价仍在加载时，评价区头部副标题会短暂显示「还没有评价，来写第一条吧」（与下方「正在加载评价…」矛盾）。已在 `detail.vue` 将副标题改为计算属性 `reviewsHeadSub`（加载中「正在加载评价…」、失败「评价加载失败，请稍后重试」、无评价「还没有评价，来写第一条吧」），重新构建部署 H5 后线上 H5 11/11、本地 H5 11/11 均通过。另将 H5 测试脚本「评价校验」步骤改为先等待列表加载完成再断言，避免慢网时序抖动。
- 截图：`ui-shots-v04-online/`。

### 4. 线上数据状态（测试后）

| 项目 | 数量 |
|---|---|
| 店铺 | 8 家，全部 `published`（无 pending / rejected / offline） |
| 榜单 | 3 条 `published` 示例榜单（7 条榜单条目） |
| 评价 | 0 条（测试评价全部清理） |
| 投票 | 0 条（测试投票全部取消） |
| 已清理 | 接口测试自建店铺（评价测试店 A / B、投票测试店 D 等）、管理后台 UI 测试 3 条评价与 5 票、H5 UI 测试种子评价 / 回复 / 投票 |

> 评价 / 投票当前为空：可在管理后台「评价与投票」查看空态，或由用户端提交后在管理后台回复 / 隐藏 / 查看投票统计。

## 四、Android APK 云打包

- 账号：DCloud `3359863967@qq.com`（已完成手机号验证）。首次执行 `cli pack` 提示「未检测到已打开的HBuilder，请先执行 cli open 启动后再重试」；先执行 `xvfb-run -a /opt/HBuilderX/cli open` 启动 HBuilderX，随后 `cli user info` 返回 `3359863967@qq.com`。
- 项目：`/workspace/campus-food-map/app`，AppID `__UNI__EE3DA10`，版本 `v0.4.0` / `versionCode 400`，`.env.production` 为 Railway HTTPS 地址。
- 命令（HBuilderX 5.39 Linux CLI，云端证书）：

```bash
export LD_LIBRARY_PATH=/opt/HBuilderX
xvfb-run -a /opt/HBuilderX/cli open
xvfb-run -a /opt/HBuilderX/cli pack \
  --project /workspace/campus-food-map/app \
  --platform android \
  --android.packagename com.campus.foodmap \
  --android.androidpacktype 3 \
  --ignoreWarnings true
```

- 结果：项目编译成功 → 提交云端（08:20:17）→ 状态 `Being prepared` → `Packing` → `packaging success`（08:23:10 完成）。
- 证书类型输出：`Android Cloud Certificate`。
- 安装包：`/workspace/campus-food-map/release/campus-food-map-v0.4.0.apk`（36 MB，SHA-256 `136a475d0322b46a7daeede4f566c7f5227579ba6974af85c42779327716d375`）。
- 包内核对：

| 检查项 | 结果 |
|---|---|
| `assets/apps/__UNI__EE3DA10/www/manifest.json` | `id = __UNI__EE3DA10`，`version.name = v0.4.0`，`version.code = 400` |
| `aapt2 dump badging` | `package: com.campus.foodmap`，`versionCode='400'`，`versionName='v0.4.0'`，`sdkVersion 23` / `targetSdkVersion 34`，`application-label: 校园食集（Campus Eats）` |
| `app-service.js` 内联接口 | `https://campus-food-map-api-production.up.railway.app/api` 出现 2 次；含 `/reviews`、`/vote` 调用及「人气投票」「同学评价」「加载更多评价」「评价已提交」「投票成功」「已取消今日投票」「请填写评价内容」「正在加载评价」「评价加载失败，请稍后重试」「当前显示离线缓存」等文案 |
| 调试地址扫描（包内应用资源） | `127.0.0.1` 0、`localhost` 0、`41485` 0、`index.html` 0；`web-view` 仅 UniApp 运行时文件（`uni-app-view.umd.js`、`app.css`） |
| 签名 | `META-INF/CERT.RSA` / `CERT.SF` / `MANIFEST.MF` 存在（云端证书签名） |
| 明文流量 | `usesCleartextTraffic=false` |
| 权限 | 源 `manifest.json` 仅声明 `INTERNET`；云打包基座自动合并的权限与 v0.3.0 一致（含存储、网络状态、厂商角标等共 18 项） |

- 未执行项：沙箱环境无 Android 真机 / 模拟器，**未进行真机安装与运行验收**；需在手机安装 `release/campus-food-map-v0.4.0.apk` 后按 `docs/deploy-free.md` 第十二节第 5 步与 `docs/testing.md` 清单复测（首页校园榜单、店铺详情人气投票 / 取消投票 / 刷新保持、提交评价 / 重复评价拦截 / 加载更多评价 / 店家回复、断网缓存与失败重试、收藏）。安装前先卸载旧版 v0.3 APK（签名不同）。

## 五、遗留问题与说明

1. **v0.4 本地与线上阶段发现并修复的问题**（均已回归）：
   - 本地：`votes.vote_date` 在 `pg` 驱动中被解析为 JS Date，测试脚本改用 `vote_date::text` 断言（非产品缺陷）；管理后台 UI 脚本对 `v-show` 隐藏 Tab 的重复元素改用 `:visible` 过滤（非产品缺陷）。
   - 线上：H5 首轮 10/11——刷新后评价仍在加载时，评价区头部副标题短暂显示「还没有评价，来写第一条吧」，与下方「正在加载评价…」矛盾。已改为计算属性 `reviewsHeadSub`（加载中「正在加载评价…」/ 失败「评价加载失败，请稍后重试」/ 空态「还没有评价，来写第一条吧」），重新构建部署 H5，线上 H5 11/11、本地 H5 11/11 通过；测试脚本同步改为先等待列表加载完成。
   - 云打包：首次 `cli pack` 报「未检测到已打开的HBuilder」，先执行 `cli open` 后打包成功。
2. **上传目录持久性**（沿用 v0.3 说明）：Railway 实例文件系统非持久化，重新部署后历史上传的榜单封面等图片可能丢失；当前 3 条示例榜单封面若失效可重新上传或在后台移除（前端显示占位）。后续可接入 Supabase Storage。
3. **评价 / 投票数据现状**：线上测试后 `reviews = 0`、`votes = 0`，管理后台「评价与投票」与用户端详情页均显示空态；提交评价后即展示，管理后台可回复 / 隐藏 / 删除；投票统计按店铺排名随投票累积更新。
4. **APK 下载链接**：DCloud CLI 返回的下载链接为临时地址（限次数下载），已下载保存到 `release/campus-food-map-v0.4.0.apk`，后续请以该本地文件为准。
5. **未完成功能**：用户端评价编辑 / 删除、评价图片、举报与审核队列、投票排行公开页、多管理员与细粒度权限、图片持久化（Supabase Storage）仍不在 v0.4.0 范围内；真机安装验收需在实体 Android 设备上完成。
6. **每日限制边界**：评价与投票的「每天」按 Asia/Shanghai 自然日（UTC+8）计算，次日 00:00 起同一设备可再次评价 / 投票；客户端本机 `campus_food_my_votes` 仅作离线展示辅助，最终以服务端 `hasVotedToday` 为准。
