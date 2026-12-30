# 校园食集（Campus Eats） · 测试用例与测试记录（v0.9.0）

## v0.9.0 关闭匿名 / 暂无评分 / 用户管理验收记录（2026-12-29，本次）

> 环境：本机 PostgreSQL 16（`campus_food_v090_test`，旧版 schema + seed + 既有数据 → 备份 → 迁移连续执行两次）+ 本地模拟 Supabase Auth（`server/scripts/mock-supabase-auth.mjs`，HS256，端口 54391）+ 本地 NestJS 3100（`THROTTLE_LIMIT=10000 AUTH_THROTTLE_LIMIT=10000`）。

### 自动化与构建结果

| 项目 | 命令 / 脚本 | 结果 |
|---|---|---|
| v0.9.0 交付验收 89 项 | `cd server && PATH=/usr/lib/postgresql/16/bin:$PATH DB_PASSWORD=postgres DB_NAME=campus_food_v090_test API_BASE=http://127.0.0.1:3100 python3 scripts/acceptance-v0_9_0.py` | **89 / 89 通过，0 失败** |
| v0.9.0 RLS 57 项 | `python3 server/scripts/rls-v0_9_0-test.py` | **57 / 57 通过** |
| v0.8.0 RLS 回归 47 项 | `python3 server/scripts/rls-v0_8_0-test.py` | 47 / 47 通过 |
| 后端构建 | `cd server && npm run build` | 通过 |
| 管理后台构建 | `cd admin && npm run build` | 通过（产物 `admin/dist/`） |
| 用户端 H5 构建 | `cd app && npm run build:h5` | 通过（产物 `app/dist/build/h5/`） |
| 用户端 App 资源构建 | `cd app && npm run build:app` | 通过（manifest `v0.9.0` / `versionCode 900`） |
| 健康检查 | `GET /health` | `{"status":"ok","service":"campus-food-map-server","version":"0.9.0",...}` |
| 公开接口 | `GET /api/shops`、`GET /api/rankings` | 统一 `{code:0,message:"ok",data:{...}}`，仅公开内容 |
| 红线扫描 | `web-view` / `127.0.0.1` / `localhost` / `41485` | 业务源码与构建产物未发现（`admin/dist` 第三方库字符串除外） |

### 89 项验收逐条结果

| # | 测试项 | 结果 |
|---|---|---|
| 1–10 | 游客浏览公开内容、游客不能发帖 / 评论 / 评分、登录后显示账号昵称、发帖页无昵称输入框、前端传入 `author_name` 被忽略、不显示匿名用户、未设置昵称时提示完善资料、修改昵称后新内容使用新昵称 | 通过 |
| 11–14 | 无有效评分显示「暂无评分」、不显示 `0.0`、平台测评单独显示、平台测评不能代替用户评分 | 通过 |
| 15–26 | 登录后评分、同一用户重复评分被拒、修改自己的评分、不能修改他人评分、评分范围校验、提交 / 修改 / 隐藏 / 恢复 / 删除评价、删除后平均分 / 评分人数 / 星级分布更新 | 通过 |
| 27–32 | 管理员设置 / 修改 / 删除平台测评、管理员不能修改用户评分、普通用户不能设置平台测评、普通用户不能删除他人评分 | 通过 |
| 33–36 | 管理员隐藏 / 删除 / 恢复恶意评分、保存审计记录 | 通过 |
| 37–47 | 高分榜自动生成、评分人数不足 / 无评分店铺不进入高分榜、编辑推荐使用平台测评、平台测评计入时显示计算规则、店铺下架后从榜单移除、管理员创建 / 设置规则 / 发布 / 下架榜单、管理员不能直接指定第一名 | 通过 |
| 48–56 | 帖子置顶 / 取消置顶 / 置顶优先展示 / 置顶过期 / 隐藏帖子不能置顶、加精 / 隐藏 / 恢复 / 删除帖子 | 通过 |
| 57–62 | 管理员查看用户列表 / 搜索用户 / 查看用户帖子 / 评论 / 评分 / 举报记录 | 通过 |
| 63–72 | 管理员禁止 / 恢复评分、禁言 / 解除禁言、封禁 / 解除封禁；被禁言用户不能发帖 / 评论 / 评分；被封禁用户不能登录 | 通过 |
| 73–75 | 普通用户不能访问用户管理（403）；未登录 401；普通用户管理接口 403 | 通过 |
| 76–80 | 不显示手机号和邮箱、不显示私信内容、检查现有数据、检查 RLS、检查 `web-view` | 通过 |
| 81–89 | 检查 `127.0.0.1` / `localhost` / `41485`、后端构建、管理后台构建、UniApp 构建、`/health`、`/api/shops`、`/api/rankings` | 通过 |

> 说明：验收脚本中的关键项（游客权限、匿名关闭、昵称、暂无评分、半星评分 / 审核 / 平台测评、审计、自动榜单、帖子管理、用户管理、禁言 / 封禁、敏感信息与私信脱敏、旧数据保留、RLS、红线、三端构建、健康检查）均由自动化断言验证；完整逐条日志见脚本输出。

## v0.7.0 更名 / 发帖昵称 / 管理员信息验收记录（2026-12-28）

> 环境：本机 PostgreSQL 16（`campus_food`，本轮环境重建后按最新 `schema.sql` + `npm run seed` 初始化）+ 本地模拟 Supabase Auth（`scripts/mock-supabase-auth.mjs`，HS256）+ 本地 NestJS 3000；用户端 H5 开发服务 5174 与管理后台 5173（Chromium 实测）；生产 Supabase 未执行 v0.7 迁移与部署（需先备份，见 `docs/deploy-status-v0.7.0.md`）。

### 自动化与构建结果

| 项目 | 命令 / 脚本 | 结果 |
|---|---|---|
| 后端构建 | `cd server && npm run build` | 通过 |
| 管理后台构建 | `cd admin && npm run build` | 通过（产物 `admin/dist/`） |
| 用户端 H5 构建 | `cd app && npm run build:h5` | 通过（产物 `app/dist/build/h5/`） |
| 用户端 App 资源构建 | `cd app && npm run build:app` | 通过（manifest `v0.7.0` / `versionCode 700`） |
| v0.7.0 交付验收 35 项 | `DB_PASSWORD=... API_BASE=http://127.0.0.1:3000 ADMIN_EMAIL=... ADMIN_PASSWORD=... python3 server/scripts/acceptance-v0_7_0.py` | **35 / 35 通过** |
| 社区 / 投票 / 举报回归 | `API_BASE=http://127.0.0.1:3000/api ADMIN_EMAIL=... ADMIN_PASSWORD=... python3 server/scripts/community-test.py` | **65 / 65 通过** |
| v0.6 账号 / 收藏 / 店铺回归 | `API_BASE=http://127.0.0.1:3000 ADMIN_EMAIL=... ADMIN_PASSWORD=... python3 server/scripts/smoke-test.py` | **53 / 53 通过** |
| RLS 最小权限（含 author_id / author_name 防伪造） | `DB_PASSWORD=... python3 server/scripts/rls-test.py` | **79 / 79 通过** |
| 新旧结构迁移与幂等 | 旧 v0.7 结构 + 既有帖子 / 评论 → `pg_dump` 备份 → 连续执行 `20261228_v0_7_0_author_nickname.sql` 两次 | 通过；`author_id` 回填为 `user_id`、`author_name` 回填 `profiles.nickname`；店铺 / 榜单数据保持 |
| 浏览器：管理后台 | Chromium 1440 / 本地 5173 | 管理员登录进入 `/dashboard`；导航含社区管理、管理员信息；`/admin-info` 显示「超级管理员」与「切换到用户端」；退出确认后返回登录页；普通用户登录被拒并跳转用户端 |
| 浏览器：用户端 H5 | Chromium 390 / 本地 5174 | `browser_demo@campus.edu` 登录后进入首页并显示「校园食集」；发帖页只读显示「发布身份（来自账号资料）浏览器同学」且无昵称输入框 |

### 35 项验收测试逐条结果

| # | 测试项 | 结果 | 验证方式 / 证据 |
|---|---|---|---|
| 1 | 注册账号 | 通过 | `POST /api/auth/register` 成功并返回会话与用户 |
| 2 | 设置默认昵称 | 通过 | 未传昵称时默认昵称为邮箱前缀（截断至 20 字），角色 `user` |
| 3 | 登录普通用户 | 通过 | `POST /api/auth/login` 返回 `role=user` 与 access token |
| 4 | 发帖页面没有昵称输入框 | 通过 | `create.vue` 无 `form.nickname` / 昵称 `v-model`；仅只读展示当前账号昵称；浏览器实测无昵称 textbox |
| 5 | 帖子显示账号昵称 | 通过 | 发帖响应 `authorName` 与 `author.nickname` 均为当前资料昵称 |
| 6 | 评论显示账号昵称 | 通过 | 评论响应 `authorName` / `author.nickname` 均为当前资料昵称 |
| 7 | 前端传入 author_name 时被忽略 | 通过 | 请求体传 `author_name / authorName=前端伪造昵称`，响应仍为真实账号昵称 |
| 8 | 后端根据登录用户写入 author_id | 通过 | 帖子 / 评论 `authorId == user.id`，DB `author_id` 与 `user_id`、`author_name` 一致 |
| 9 | 普通用户不能伪造作者 | 通过 | 传入 `userId / authorId` 被白名单拒绝 400；RLS 直写伪造 author_id / author_name 亦被拒绝 |
| 10 | 修改个人资料昵称 | 通过 | `PATCH /api/auth/profile` 更新昵称成功 |
| 11 | 新帖子使用新昵称 | 通过 | 修改昵称后发帖 `authorName` 为新昵称 |
| 12 | 普通用户登录进入用户端 | 通过 | 用户端登录页默认 `reLaunch('/pages/index/index')`；H5 实测跳转首页 |
| 13 | 管理员登录进入管理后台 | 通过 | 管理员 `role=super_admin` 登录后进入 `/dashboard`，导航与管理员信息页正常 |
| 14 | 普通用户不能进入管理后台 | 通过 | 管理后台登录页角色判断 + 路由守卫 `fetchProfile` 校验；普通用户登录被拒并跳转用户端 |
| 15 | 普通用户调用管理接口返回 403 | 通过 | `GET /api/admin/posts` 携带普通用户 token → 403 |
| 16 | 未登录调用管理接口返回 401 | 通过 | `GET /api/admin/posts` 无 token → 401 |
| 17 | 管理员可审核店铺 | 通过 | 用户提交店铺为 `pending`，管理员 `approve` 后公开详情为 `published` |
| 18 | 管理员可删除违规帖子 | 通过 | 管理员 `DELETE /api/admin/posts/:id` 后公开详情 404，管理端 `hidden` 列表保留 |
| 19 | 管理员可删除违规评论 | 通过 | 管理员 `DELETE /api/admin/comments/:id` 后公开评论列表不再显示 |
| 20 | 退出登录 | 通过 | `/api/auth/logout` 返回 `loggedOut=true`，refreshToken 失效 401；App 退出后 `reLaunch` 登录页；管理后台退出实测回登录页 |
| 21 | 游客浏览 | 通过 | 无 token 访问店铺、榜单、帖子列表 / 详情 / 评论、投票列表均 200 且仅公开状态 |
| 22 | 游客不能发帖 | 通过 | `POST /api/posts` → 401 |
| 23 | 游客不能评论 | 通过 | `POST /api/posts/:id/comments` → 401 |
| 24 | 游客不能收藏 | 通过 | `POST /api/favorites` → 401 |
| 25 | 游客不能投票 | 通过 | `POST /api/votes/:id/options/:optionId` → 401 |
| 26 | 检查 RLS | 通过 | `rls-test.py` 79 项通过（含 author 防伪造、唯一约束、角色不可提权） |
| 27 | 检查 web-view | 通过 | `app/dist/build/{app,h5}`、`admin/dist`、`app/src`、`admin/src` 均未命中 `<web-view>` |
| 28 | 检查 127.0.0.1 | 通过 | App / H5 / 管理后台构建产物与业务源码未命中；`server/src` 仅保留本地开发 CORS / DB 主机校验与生产禁止回环校验逻辑 |
| 29 | 检查 localhost | 通过（附说明） | 业务源码与 App 构建产物未命中；`admin/dist/assets/index-*.js` 命中 1 处为第三方 axios 内置 URL 校验/回退常量，非业务接口配置 |
| 30 | 检查 41485 | 通过 | 全部构建产物与业务源码未命中 |
| 31 | 当前版本统一为 v0.7.0 | 通过 | 三端 `package.json`、manifest `versionName v0.7.0` / `700`、`APP_VERSION`、`/health`、管理后台登录页一致 |
| 32 | 现有数据库迁移已执行 | 通过 | 本地库具备 v0.7 全部 13 张业务表、`author_id / author_name`、2 个外键、2 个一致性约束、2 个索引；生产待备份后执行 |
| 33 | 现有店铺、榜单和社区数据完整 | 通过 | 本地种子 10 店铺（8 `published`）/ 8 分类，社区与账号数据正常；`author_id` 无空值且与 `user_id` 一致；迁移模拟验证旧数据保留 |
| 34 | 执行后端、管理后台和 UniApp 构建 | 通过 | 四类构建（server / admin / app:h5 / app:app）全部成功，产物存在 |
| 35 | 检查 /health 和 /api/shops | 通过 | `/health` 返回 `version=0.7.0`；`/api/shops` 统一响应、仅返回 `published` 店铺 |

> 补充（无昵称拦截）：临时将测试账号 `profiles.nickname` 置空后，`POST /api/posts` 与评论接口均返回 400「请先在个人资料中完善昵称后再发帖 / 评论」，恢复昵称后正常；前端发帖页同步显示前往个人中心完善的提示。

---

## v0.7.0 社区 / 投票 / 榜单调整实测记录（2026-12-28）

> 环境：本机 PostgreSQL 16（`campus_food`）+ 真实 Supabase Auth（项目 `ewuemofxypdocauxgusx`，ES256 JWKS 校验）+ 本地 NestJS 3000；用户端 H5 开发服务（Chromium）；管理后台构建。生产 Supabase 未执行 v0.7 迁移（见 `docs/deploy-status-v0.7.0.md`）。

### 自动化与构建结果

| 项目 | 命令 / 脚本 | 结果 |
|---|---|---|
| 后端编译 | `cd server && npm run build` | 通过 |
| 社区 / 投票 / 举报 e2e | `API_BASE=... ADMIN_EMAIL=... ADMIN_PASSWORD=... python3 server/scripts/community-test.py` | **65 / 65 通过** |
| RLS 最小权限 | `python3 server/scripts/rls-test.py` | **76 / 76 通过**（v0.6 31 项 + v0.7 社区 45 项） |
| v0.6 账号 / 收藏 / 店铺回归 | `python3 server/scripts/smoke-test.py`（真实 Supabase Auth） | **53 / 53 通过** |
| 迁移幂等与旧数据保留 | 旧 `votes` 表（含历史票）执行迁移两次 | 通过：`votes` → `shop_votes` 数据保留，新 7 表创建成功，重复执行无错误 |
| 管理后台构建 | `cd admin && npm run build` | 通过（Vite 构建成功；新增社区管理页面） |
| 用户端 H5 构建 | `cd app && npm run build:h5` | 通过 |
| 用户端 App 资源构建 | `cd app && npm run build:app` | 通过（manifest `v0.7.0` / `versionCode 700`） |
| 生产包红线扫描 | 扫描 `app/dist/build/app`、`app/dist/build/h5` | 未发现 `<web-view>`、`127.0.0.1`、`localhost`、`41485` |

### 36 项验收测试对应结果

| # | 测试项 | 结果 | 验证方式 / 证据 |
|---|---|---|---|
| 1 | 首次进入显示登录注册页 | 通过 | Chromium 打开 H5 显示「登录注册」，含登录 / 注册 / 游客登录 |
| 2 | 游客登录 | 通过 | 点击「先以游客身份逛逛」进入首页 `#/pages/index/index` |
| 3 | 已登录直接进入首页 | 通过 | 已登录会话打开 H5 直接进入首页；登录成功默认跳转首页 |
| 4 | 首页不再显示最新榜单 | 通过 | 首页文本检索「最新榜单」0 条；模板已移除榜单横向栏 |
| 5 | 全部榜单显示最新榜单 | 通过 | `GET /api/rankings?sortBy=latest` 返回已发布榜单；浏览器「全部榜单 / 最新榜单」两个 Tab 均显示「校园必吃榜」（其唯一店铺 DB 状态为 `published`，名称含“待审核”为测试数据名） |
| 6 | 游客浏览店铺 | 通过 | `GET /api/shops` 返回 9 家 `published` 店铺；游客首页列表正常 |
| 7 | 游客查看帖子 | 通过 | 浏览器游客打开社区帖子列表与详情 |
| 8 | 游客查看评论 | 通过 | 浏览器游客帖子详情显示 2 条评论；`GET /api/posts/:id/comments` 200 |
| 9 | 游客不能评论 | 通过 | `POST /api/posts/:id/comments` 无 Token 返回 401；店铺评价提交同样 401 |
| 10 | 游客不能收藏 | 通过 | `POST /api/favorites` 无 Token 返回 401；前端点击收藏跳转登录；收藏页未登录跳转登录 |
| 11 | 游客不能投票 | 通过 | `POST /api/votes/:id/options/:optionId` 与店铺人气投票无 Token 均返回 401 |
| 12 | 游客不能发帖 | 通过 | `POST /api/posts` 无 Token 返回 401；`GET /api/posts/mine` 401 |
| 13 | 点击收藏跳转登录 | 通过 | 首页 / 详情收藏按钮通过 `requireLogin` 保存 `favorite` 待续操作并跳转登录 |
| 14 | 点击评论跳转登录 | 通过 | 帖子详情游客点击「登录后评论」跳转登录并记录 `post-comment` |
| 15 | 点击投票跳转登录 | 通过 | 浏览器游客在投票详情点击「黄焖鸡」跳转登录页并带 `redirect=/pages/votes/detail?id=1` |
| 16 | 登录后返回原页面 | 通过 | 浏览器登录后自动返回投票详情页；`redirectTo` 原页面路径 |
| 17 | 登录后可以发帖 | 通过 | e2e 登录用户 POST `/api/posts` 200，返回 `status=published`；帖子详情含作者 |
| 18 | 登录后可以评论 | 通过 | e2e 登录用户评论 200，游客评论列表可见；浏览器发表评论成功 |
| 19 | 登录后可以投票 | 通过 | 浏览器登录后自动续投成功，投票人数 1→2、选项 0→1 票（50%） |
| 20 | 重复投票被拒绝 | 通过 | 同一用户第二次投票返回 400；`vote_records(user_id, vote_id)` 唯一约束兜底；票数保持 1 |
| 21 | 收藏成功 | 通过 | 收藏接口及云端同步沿用 v0.6 smoke 53 项回归；未登录已拦截 |
| 22 | 点赞成功 | 通过 | e2e 点赞 200 `likeCount=1`；重复点赞幂等；浏览器点赞 1→2；取消点赞恢复 0 |
| 23 | 编辑自己的帖子 | 通过 | `PATCH /api/posts/:id` 作者 200；非作者 403 |
| 24 | 删除自己的帖子 | 通过 | `DELETE /api/posts/:id` 作者 200；删除后公开详情 404 且列表不包含 |
| 25 | 普通用户不能删除他人帖子 | 通过 | 用户 B 删除用户 A 帖子返回 403；评论同理返回 403 |
| 26 | 管理员可以删除违规内容 | 通过 | 管理员 `DELETE /api/admin/posts/:id`、`/api/admin/comments/:id` 返回 `hidden`；公开接口 404 / 列表排除；帖子关联投票同步下架；支持恢复帖子 |
| 27 | 举报提交成功 | 通过 | 登录用户举报帖子 / 评论均 200 且 `status=pending`；游客 401；举报列表含举报原因与举报人 |
| 28 | 退出登录返回登录页 | 通过 | 浏览器个人中心「退出登录」确认后回到登录注册页 `#/` |
| 29 | 管理接口鉴权 | 通过 | 游客 `/api/admin/posts` 401；普通用户 403；管理员 200；列表 / 评论 / 举报接口均鉴权 |
| 30 | 公开接口不返回 pending / rejected / offline | 通过 | 店铺公开列表全部 `published`；帖子 / 评论 / 投票隐藏内容 404 或排除；榜单仅 `published`；管理员下架后公开不可见 |
| 31 | 断网读取缓存 | 通过（沿用 v0.6 场景） | 首页继续使用 `storage.js` 缓存与失败回退；社区帖子列表新增 `campus_food_posts_cache_*` 回退缓存；本轮未单独模拟断网，v0.6 H5 离线场景保持；构建通过 |
| 32 | 检查 RLS | 通过 | `rls-test.py` 76 项通过（游客只读 normal、普通用户仅写自己、唯一约束、管理员全量、角色不可提权） |
| 33 | 检查 web-view | 未发现 | `app/src` 与生产构建产物无 `<web-view>` / `web-view` |
| 34 | 检查 127.0.0.1 | 生产包未发现 | 用户端源码页面与 `app/dist/build/{h5,app}` 未发现；仅 `app/vite.config.js` 本地开发代理与后端启动/安全校验代码包含回环地址校验/目标，不进入正式接口配置 |
| 35 | 检查 localhost | 生产接口与用户端包未发现 | 用户端源码与 `app/dist/build/{h5,app}` 未发现；生产 `app/.env.production` 为 Railway HTTPS 地址；管理后台 vendor bundle 含 Element Plus / axios 等依赖内置的 `localhost` 校验字符串，不是业务接口配置 |
| 36 | 检查 41485 | 未发现 | 源码 / 构建产物 / 配置均未发现 |

### 浏览器实测（Chromium）

- 登录优先：首次访问进入登录页；游客登录 → 首页；首页搜索 / 分类 / 店铺列表 / 今天吃什么 / 上传店铺均存在，页面无「最新榜单」文本。
- 社区：游客可进入社区列表与帖子详情，查看评论与内嵌投票；游客点击投票选项跳转登录，登录后返回原页面并自动完成投票（票数变化），可发表评论与点赞。
- 榜单：游客可进入全部榜单，查看「全部榜单 / 最新榜单」Tab 与已发布榜单「校园必吃榜」及其详情（数据库确认详情条目店铺为 `published`）。
- 退出：清除登录会话后回到登录注册页。
- 管理后台实测（Chromium 1440×950）：管理员登录成功；侧边栏「社区管理」打开 `/moderation`；帖子管理（3 条）、评论管理（7 条）、举报管理（2 条）三个 Tab 均正常加载并显示「删除违规 / 恢复展示 / 标记已处理 / 驳回举报」等操作按钮，无控制台错误。

## v0.6.0 账号系统实测记录（2026-12-28）

| 检查项 | 方式 | 结果 |
| --- | --- | --- |
| 游客浏览公开店铺与榜单 | 接口 + H5 浏览器 | ✅ 仅返回 published / 已发布榜单，游客无登录拦截 |
| 用户注册 / 登录 / 刷新 / 退出 | `npm run test:e2e`（真实 Supabase Auth，53 项） | ✅ 注册默认 role=user；退出后 refreshToken 失效 401；JWT 为 ES256 且经 JWKS 校验通过 |
| 未登录提交店铺 | 接口 + H5 点击上传店铺 | ✅ 接口 401；H5 弹窗提示登录并可跳转登录页 |
| 登录后上传店铺 / 新店 pending | 接口 + H5 浏览器 | ✅ 提示「提交成功，等待审核」；我的提交显示待审核 |
| pending 不显示在公开接口 | 接口（列表 / 详情 404）+ RLS | ✅ |
| 管理员通过 / 驳回填写原因 | 接口 + 管理后台页面 | ✅ 通过后公开可见；空原因 400；驳回原因必填并写入 shop_reviews |
| 用户查看自己的提交 | 接口（两个用户对比） | ✅ 仅返回本人提交、驳回原因与审核记录，看不到他人提交 |
| 收藏同步 + 本地缓存 | 接口 + H5 浏览器 | ✅ 收藏写入云端、收藏页显示「已与云端同步」；未登录时仅本地 |
| 断网读取缓存 | 停后端后 H5 浏览器重载 | ✅ 显示「离线缓存 · 最后同步」并渲染上次线上缓存店铺，不白屏 |
| 普通用户访问管理接口 403 / 管理员 200 | 接口（店铺、榜单、审核） | ✅ 未登录 401；普通用户 403；管理员通过 |
| RLS 隔离（本地模拟） | `python3 server/scripts/rls-test.py`（31 项） | ✅ 游客只读 published；普通用户无法提权 / 越权写店铺或收藏；可管理自己的提交与收藏；管理员可审核与管理榜单 |
| RLS 隔离（真实 Supabase 在线） | PostgREST + anon key / 真实用户与管理员 access token（30 项） | ✅ anon 仅可读 published 店铺 / 榜单 / 启用分类，无法读 profiles / favorites 或写店铺；普通用户仅能读改自己 profile（不能改 role 提权）、仅能读写自己的收藏、只能提交 pending 且 submitted_by 为本人，不能直接插入 published、不能写 shop_reviews；管理员可读全部 profiles、可审核店铺；临时数据已清理 |
| 真实 Supabase 迁移与结构 | Management API SQL 执行迁移 ×2 + 结构核验 | ✅ 连续两次幂等成功；11 张表、10 张表启用 RLS、25 条策略、`profiles → auth.users` 等外键与 `on_auth_user_created` 触发器存在；测试管理员 `admin@campus.edu` 设为 `super_admin` |
| 默认管理员不开放注册 | 注册接口 + 触发器 | ✅ 注册固定 role=user，忽略元数据 role；角色只能由数据库配置 |
| 红线扫描 | `app/src` 与 H5 生产产物 | ✅ 无 web-view、无 127.0.0.1 / localhost / 41485；线上接口为 HTTPS |
| 三端构建 | `server/admin/app` | ✅ 后端 `npm run build`、管理后台 `npm run build`、用户端 `npm run build:h5` 与 `build:app` 通过 |
| 生产部署（Railway + Cloudflare Pages） | 线上 `/health`、管理后台 / H5 静态资产、生产 API 16 项 + CORS 白名单 | ✅ Railway 后端 v0.6.0、Cloudflare Pages 管理后台 / H5 v0.6.0；生产接口注册 / 登录 / 资料 / 刷新 / 提交 pending / 我的提交 / 管理员审核通过 / 公开详情 / 收藏同步 / 权限 403 / 退出全部通过；测试数据已清理 |
| Android 云打包 | HBuilderX 5.39 + DCloud 云端证书 | ✅ `release/campus-food-map-v0.6.0.apk`（36 MB，v0.6.0 / versionCode 600，SHA-256 `c3598706b07b8b4ae4dfee82d6407d34d207d160c9e545d7697e1e4d5f71bbcf`）；内嵌 HTTPS Railway API，无红线项；真机安装待人工执行 |

> 说明：真实 Supabase 项目 `ewuemofxypdocauxgusx` 已完成 v0.6.0 迁移、`mailer_autoconfirm=true` 配置与管理员角色授权，后端使用真实 `SUPABASE_URL / SUPABASE_ANON_KEY` 并通过 ES256 JWKS 校验 JWT；`server/scripts/mock-supabase-auth.mjs` 仅保留用于无网络本地开发。真实环境验证与生产接口验收期间创建的测试账号、临时店铺与收藏已清理，远程仅保留管理员账号 `admin@campus.edu`（初始密码不在仓库记录，首次登录后请修改）。生产后端、管理后台、H5 与 Android APK 已全部部署 / 产出，详见 `docs/deploy-status-v0.6.0.md` 第三至六节。

依据《校园食集（Campus Eats） v0.2 开发文档》「测试用例」「验收标准」整理，覆盖后端 API、管理后台、用户端 H5 与 Android 真机（HBuilderX 云打包）。

> v0.2.1 修复：移除基于 WebView + 本地 HTTP 服务的 Android 壳（会加载 `http://127.0.0.1:<随机端口>/index.html` 并报 `net::ERR_HTTP_RESPONSE_CODE_FAILURE`）。当前 `app/` 为原生 UniApp 工程，`pages.json` 首页为 `pages/index/index`，无 `<web-view>`，数据经 `uni.request` 请求 NestJS API；接口地址由 `.env.development`（开发，局域网 IP，从 `.env.development.example` 复制，不入库）/ `.env.production`（正式，HTTPS 域名）配置。Android 安装包通过 HBuilderX 云打包产出。

## 一、自动化验证记录（本次交付实测）

| 范围 | 方式 | 结果 |
|---|---|---|
| 第一阶段验收（2026-12-28） | 真实 PostgreSQL 16 + NestJS（3000）+ 管理后台（Chromium 1440×950）+ UniApp H5（Chromium 390×844，局域网 IP）+ 生产模式实例（3100） | 后端 82 项回归全部通过；验收接口与安全实测 55 项通过；管理后台端到端 32 项通过；H5 端到端 25 项通过；构建与全局地址扫描通过（详见 `docs/CHANGELOG.md`） |
| 后端 API | `ADMIN_PASSWORD=<测试密码> npm run test:e2e`（`scripts/smoke-test.py`，真实 PostgreSQL 16） | **82 项断言全部通过** |
| 管理后台 | 无头 Chromium（1440×950）端到端 25 个功能点 | 登录、数据概览、店铺新增/编辑/上下架/筛选/删除二次确认、分类 CRUD、封面图上传、修改密码并重新登录、退出、失效 Token 跳转全部通过 |
| 用户端 H5 | 无头 Chromium（手机 390×844）22 项端到端断言 | 首页 8 家线上店铺、分类、搜索、详情 `GET /api/shops/:id`、收藏、设置页、断网读缓存、无缓存 10 家示例全部通过 |
| 用户端 Android 工程 | 全局搜索关键字、`npm run build:app` 编译原生 App 资源、构建产物接口地址核对 | `app/src` 无 `web-view`、`127.0.0.1`、`localhost`、`41485` 引用；首页 `pages/index/index`；App 资源编译通过；旧 WebView 壳 APK 已移除；v0.6.0 云打包 APK 已生成，真机安装与运行验收待人工执行 |
| 生产模式与部署配置 | 构建后以 `NODE_ENV=production` 启动独立实例 | `/health` 返回 `status=ok`；`/api/health` 统一响应；`SWAGGER_ENABLED=false` 时 `/api/docs` 404；白名单来源返回 ACAO、`localhost` 不返回；上传返回 HTTPS 地址且 `MAX_FILE_SIZE` 生效（1MB 时响应 `maxSize=1048576`、超限 413 提示 1MB）；普通 `admin` 删除分类返回 403；82 项接口回归 + H5/管理后台构建通过 |

### 后端 82 项断言覆盖

- 健康检查（根路径 `/health` 返回 `status=ok`；`/api/health` 为统一结构且 `code=0`）、未知接口 404 统一响应、Swagger UI（`/api/docs`，旧 `/docs` 302）与 OpenAPI JSON 可访问
- 登录失败 400/401、登录成功返回 `token` 且不泄露 `password_hash`、未携带 Token 访问管理接口 401、错误 Token 401
- 角色权限：普通 `admin` 访问仅 `super_admin` 可用的删除分类接口返回 403（手工插入临时账号验证后清理）
- 公开 `GET /api/shops` 只返回 `published` 且分类 `active` 的店铺（待审核 / 已下架不出现）、详情访问非公开店铺返回 404
- 搜索、分类筛选、`rating` / `price` 排序与 `order`、分页字段、非法参数（负页码、超限 `pageSize`、非法枚举）返回 400
- 分类 CRUD：新增重名 409、更新、删除有店铺分类 409、删除空分类成功、`active/inactive` 对用户端可见性的影响
- 店铺 CRUD：新增默认 `pending`、更新（含推荐菜整体替换）、上下架、删除；校验失败 400（缺字段、非法分类、价格负数等）
- 图片上传：PNG / JPG / WEBP 成功并可通过 `/uploads/...` 访问；文件名使用 `YYYYMM/<uuid>.<ext>` 且不含原始文件名；响应含 `maxSize`；字段名不是 `file` 返回 400 且提示字段名；txt 类型 400；伪造 PNG 魔数 400；超过 5MB 返回 413 且提示 5MB；未登录上传 401
- 数据概览返回 10 总数 / 8 上架 / 1 待审核 / 1 下架 / 8 分类，最近新增 5 条按 `createdAt` 排序并含 `createdAt`
- 数据导出 / 导入：导出 11 条（含 3 种状态）、导入 `created/updated` 统计
- 修改密码：原密码错误 400、新密码不合规 400、修改成功、旧密码登录失败与新密码登录成功（测试后恢复）
- 限流与统一错误格式 `{code, message, data}`

### 用户端 H5 实测场景（Chromium 390×844，`/tmp/app_e2e.py`，22/22 通过）

| 场景 | 结果 |
|---|---|
| 首页首次加载 | 通过局域网 IP 访问 H5，调用 `GET /api/shops` 与 `GET /api/categories`，展示 8 家线上店铺，状态「线上数据 · 同步于 12-28 02:16」 |
| 分类筛选 | 点击「面食」仅显示「二食堂兰州拉面」 |
| 关键词搜索 | 输入「豆浆」仅显示「宿舍区早阳豆浆」 |
| 详情与缓存 | 点击店铺进入详情，确认发出 `GET /api/shops/:id`；展示推荐菜 / 简介 / 标签；详情写回 `campus_food_shops` |
| 收藏 | 详情页收藏成功显示「已收藏」，收藏页显示 1 家 |
| 设置页 | 显示版本 `v0.2.0-test` 与局域网接口地址，页面地址不含 `127.0.0.1` / `localhost` |
| 断网读缓存 | 拦截 `http://<局域网IP>:3000/api/**` 后点击「刷新数据」，显示「离线缓存 · 最后同步 …」并保留 8 家店铺 |
| 无缓存 + 断网 | 清空 `localStorage` 后重载，显示 10 家内置示例数据（`source=sample`），页面不空白、无异常页 |
| 运行时检查 | 首页 URL 无 41485 / index.html；DOM 无 `web-view`；无未捕获 JS 异常 |
| 生产构建 | `VITE_API_BASE_URL=https://api.example.com/api npm run build:h5` 成功，产物内联 HTTPS 地址且含 `_redirects`；传入 HTTP 地址时构建 exit 1；产物无 `127.0.0.1` / `localhost` / `41485`；`web-view` 仅来自 UniApp 运行时组件清单 |

### 管理后台实测场景（Chromium 1440×950，`/tmp/admin_e2e.py`）

| 场景 | 结果 |
|---|---|
| 登录与数据概览 | 登录后进入 `#/dashboard`；店铺总数 10、已上架 8、待审核 1、已下架 1、分类 8；最近新增 5 条（首条为最新创建的示例店铺），标题「最近新增的店铺」 |
| 导航 | 数据概览 / 店铺管理 / 分类管理 / 数据与备份 / 修改密码 / 退出 |
| 新增店铺 | 表单填写名称、分类、状态、位置、营业时间、价格、评分、标签、简介；选择本地 PNG 调用 `POST /api/upload` 成功并回显 `http://<IP>:3000/uploads/...`；创建后出现在列表 |
| 编辑店铺 | 打开抽屉回填详情，修改名称与人均价格后保存，列表更新 |
| 上下架 | 下架二次确认 → 状态「已下架」；重新上架二次确认 → 状态「已上架」 |
| 筛选与搜索 | 状态筛选「已下架」只显示下架店铺；关键词搜索命中新店铺；重置恢复 10 家 |
| 删除确认 | 首次确认框点「取消」店铺保留；再次删除并确认后列表恢复 10 家 |
| 分类管理 | 新增分类成功、编辑改名成功、空分类删除确认后恢复 8 个分类 |
| 修改密码 | 独立 `/password` 页面修改密码后跳回登录页；旧密码登录失败、新密码登录成功；再次改回原密码成功 |
| 退出与 401 | 退出确认后清除本地 token；写入无效 token 访问仪表盘被路由守卫重定向到登录页 |
| 控制台 | 无未捕获 JS 异常；出现的 401 来自主动测试错误密码，属预期 |

## 二、手工测试用例

| # | 模块 | 用例 | 操作步骤 | 预期结果 | 状态 |
|---|---|---|---|---|---|
| 1 | 管理后台 | 管理员登录 | 使用 `ADMIN_USERNAME` / `ADMIN_PASSWORD` 登录 | 进入仪表盘，右上角显示用户名；刷新页面保持登录 | 自动化通过 |
| 2 | 管理后台 | 新增店铺并上架 | 店铺管理 → 新增 → 填必填项 → 上传封面图 → 保存 → 上架 | 列表出现新店铺；用户端刷新后可见 | 待测试 |
| 3 | 管理后台 | 编辑店铺 | 编辑 → 修改价格 / 推荐菜 → 保存 | 列表与用户端详情同步更新 | 待测试 |
| 4 | 管理后台 | 下架店铺 | 已上架店铺点击「下架」 | 状态变为已下架；用户端刷新后该店消失；直接访问详情返回 404 | 待测试 |
| 5 | 管理后台 | 删除店铺 | 删除并确认 | 列表移除；用户端刷新后消失 | 待测试 |
| 6 | 管理后台 | 图片上传校验 | 上传 >5MB 图片 / 非图片文件 | 前端或后端提示仅支持 jpg/jpeg/png/webp 且不超过 5MB | 待测试 |
| 7 | 管理后台 | 分类有店铺时删除 | 在「快餐」分类点击删除 | 返回 409「该分类下仍有 N 家店铺，无法删除」 | 待测试 |
| 8 | 管理后台 | 修改密码 | 「修改密码」页输入原密码、新密码、确认 | 成功后退出登录；旧密码登录失败、新密码登录成功 | 自动化通过 |
| 9 | 用户端 | 首次启动同步线上 | 清空浏览器存储后访问 H5 | 自动进入线上数据，展示 8 家已上架店铺，状态「线上数据 · 同步于 …」 | 自动化通过 |
| 10 | 用户端 | 搜索「黄焖鸡」 | 首页搜索框输入「黄焖鸡」 | 显示「一食堂黄焖鸡」（命中店名 / 推荐菜） | 待测试 |
| 11 | 用户端 | 搜索不存在内容 | 输入不存在的关键词 | 显示「没有找到匹配的店铺」空状态 | 待测试 |
| 12 | 用户端 | 分类筛选与排序 | 切换分类 / 排序（评分、价格↑、价格↓） | 列表仅显示对应分类并按规则排序，可与搜索叠加 | 分类筛选自动化通过 |
| 13 | 用户端 | 收藏与取消收藏 | 卡片心形按钮 / 详情页「收藏店铺」→ 打开收藏页 | 收藏页显示对应店铺；取消后移除；已下架店铺不出现在收藏页 | 收藏自动化通过 |
| 14 | 用户端 | 随机推荐 | 点击「今天吃什么」→「再抽一次」→「查看详情」 | 从当前筛选结果抽一家；筛选为空时提示无法抽取；可跳详情 | 待测试 |
| 15 | 用户端 | 详情页内容 | 打开任一店铺详情 | 推荐菜（含价格）、简介、标签、档案（分类 / 位置 / 营业时间 / 更新时间）、收藏按钮；无编辑 / 删除入口 | 待测试 |
| 16 | 用户端 | 离线缓存回退 | 断开网络或关闭后端后刷新首页 / 详情 | 仍展示缓存店铺，顶部状态显示「离线缓存 · 最后同步 …」，不弹错误白屏 | 自动化通过 |
| 17 | 用户端 | 设置接口地址 | 设置 → 设置接口地址 → 输入 `http://<电脑IP>:3000/api` → 保存并同步 | 保存成功并同步线上数据；回到首页状态「线上数据」 | 待测试 |
| 18 | 用户端 | 接口地址校验 | 清空地址后点击「保存并同步」 | 提示「请输入以 http:// 或 https:// 开头的接口地址」，不修改当前地址 | 待测试 |
| 19 | 用户端 | 导出收藏 JSON | 收藏至少 1 家 → 设置 → 导出收藏 JSON | H5 下载 `campus-food-favorites-YYYYMMDD.json`（仅含收藏店铺）；无收藏时提示 | 待测试 |
| 20 | 用户端 | 导入合法 JSON | 设置 → 导入 JSON 文件 / 粘贴 JSON → 导入 | 提示「成功导入 N 家店铺」；首页显示本地导入数据；手动刷新后以线上为准 | 待测试 |
| 21 | 用户端 | 导入非法 JSON | 导入非数组 / 缺 `id`/`name` / `price` 非数字 / `rating` 超范围 | 弹出「导入失败」并列出具体条目与原因，数据不变 | 待测试 |
| 22 | 用户端 | 清除店铺缓存 | 设置 → 清除店铺缓存 → 确认 | 店铺缓存与同步信息清空，收藏保留；重新进入自动回退示例并尝试同步 | 待测试 |
| 23 | 用户端 | 关闭重开数据保留 | 关闭浏览器 / 应用后重新打开 | 店铺缓存、收藏、接口地址均保留 | 待测试 |
| 24 | Android | 云打包 APK 安装与启动 | HBuilderX 云打包（或真机运行）安装到 Android 8.0+ | 可安装启动，显示暖纸白首页；页面为原生 UniApp（首页 `pages/index/index`），不出现 `127.0.0.1:xxxxx/index.html`，无闪退 | 待测试 |
| 25 | Android | 真机同步线上 | 使用 `.env.development` 局域网地址进行真机运行，或在设置页填写 `http://<电脑IP>:3000/api` | 成功同步 8 家店铺；断网刷新后显示「离线缓存」；清除缓存且接口不可达时显示内置示例数据 | 待测试 |
| 26 | Android | 本机数据导入导出 | 设置 → 导出收藏 JSON / 粘贴 JSON 导入 / 读取剪贴板 | 导出写入应用文档目录（失败自动复制剪贴板）；粘贴导入成功；非法 JSON 报错且数据不变 | 待测试 |
| 27 | H5 | 手机浏览器访问 | 手机访问 HTTPS 静态地址 | 页面无横向滚动，悬浮胶囊导航与全屏菜单正常 | 待测试 |
| 28 | 用户端 | 接口地址环境变量 | 修改 `.env.development` / `.env.production` 后重新构建 | 构建产物使用新地址；源码与产物均不含 `localhost` 硬编码与 WebView 壳地址 | 待测试 |

## 三、补充检查项

- 公开接口不返回 `pending` / `offline` 店铺；管理接口未带 Token 全部 401 / 403
- 表单校验：店名必填、分类必填、`price >= 0`、`rating` 0～5、推荐菜名称必填
- 删除店铺 / 分类、清除缓存、修改密码等操作有二次确认或明确反馈
- 页面不出现评价、投票、举报、榜单等 v0.2 未规划功能
- 视觉为暖调杂志编辑风：暖纸白画布 `#F6F1E7`、墨色文字 `#2A2420`（非纯黑）、陶土红 `#B5462C` + 橄榄绿 `#5F6B3A`、固定纸纹颗粒 opacity 0.03；无蓝紫渐变
- 排版：标题 Noto Serif SC、正文 Plus Jakarta Sans + Noto Sans SC；价格 / 评分 / 时间 / 计数开启 `tabular-nums`
- 用户端导航为顶部居中悬浮毛玻璃胶囊（非通栏吸顶）；手机端汉堡点击后变形为 `X` 并展开全屏毛玻璃菜单，条目错落入场
- 主要卡片、内容面板使用双层嵌套边框；主行动按钮为药丸造型并内嵌圆形图标底托
- 桌面端区块上下留白 ≥ 90px，手机端（<768px）折叠为单列；图标统一为 1.5px 线性 SVG，无 Emoji 图标
- 管理后台同样使用暖调色板（Element Plus 主题变量覆写）与顶部悬浮胶囊导航

## 四、v0.8.0 验收测试（2026-12-29）

### 自动化脚本

| 脚本 | 断言数 | 说明 | 运行命令 |
|---|---|---|---|
| `server/scripts/acceptance-v0_8_0.py` | 39 项（40 条检查） | 游客公开浏览 / 游客拦截私信与关注与认领 / 创建会话 / 禁止自聊 / 发送文本 / 会话列表 / 历史消息 / 标记已读 / 私信隔离 / 关注与取关 / 禁止自关注 / 关注列表 / 粉丝列表 / 关注内容流 / 发帖通知粉丝 / 认领提交 / 重复认领校验 / 管理员通过 / 驳回 / 解除 / 商家维护基础信息 / 商家不能审核 / 商家不能访问管理后台 / 审核结果通知 / 现有帖子评论与店铺榜单检查 / RLS / web-view / 127.0.0.1 / localhost / 41485 / 三端构建 / `/health` / `/api/shops` | `cd server && DB_HOST=127.0.0.1 DB_PORT=5432 DB_USER=postgres DB_PASSWORD=postgres DB_NAME=campus_food_v080_test API_BASE=http://127.0.0.1:3100 python3 scripts/acceptance-v0_8_0.py` |
| `server/scripts/rls-v0_8_0-test.py` | 47 项 | 自建临时库 + 模拟 Supabase `auth` 角色：游客无权限 / 会话与消息隔离 / 冒名 `sender_id` 拒绝 / 消息正文不可篡改 / 标记已读 / 关注隔离与禁自关注 / 认领仅本人可见与一店一个 `approved` / 通知仅本人 / 私信举报仅参与者 / 管理员策略 / 会话最多 2 人约束 | `cd server && DB_HOST=127.0.0.1 DB_PASSWORD=postgres python3 scripts/rls-v0_8_0-test.py` |

### 测试结果（最近一次运行）

- `acceptance-v0_8_0.py`：**40 项通过，0 失败**（含 server build、admin build、app build:h5、app build:app 通过）
- `rls-v0_8_0-test.py`：**47 项通过，0 失败**
- 本地数据库：`campus_food_v080_test` 由 v0.7 schema + seed + 既有店铺 / 榜单 / 帖子 / 评论数据先备份再升级，迁移连续执行两次成功，旧数据行数保持不变；`campus_food_v080_fresh` 直接执行最新 `schema.sql` 成功
- 红线扫描范围：`app/src`、`admin/src`、`app/dist/build/{h5,app}`、`admin/dist`；结果无 `web-view`、无 `127.0.0.1` / `localhost` / `41485` 作为接口地址（详见 `docs/deploy-status-v0.8.0.md` 的扫描范围说明）

## 五、v0.9.0 验收测试（2026-12-29）

### 自动化脚本

| 脚本 | 断言数 | 说明 | 运行命令 |
|---|---|---|---|
| `server/scripts/acceptance-v0_9_0.py` | 61 项 | 游客查看店铺 / 评分 / 评价 / 平台测评与榜单；游客不能评分（401）；登录评分；同一用户重复评分被拒绝（409）；修改 / 删除自己的评分；不能修改他人评分；评分范围与 0.5 步进校验；文字评价提交 / 修改 / 删除；管理员隐藏 / 删除 / 恢复评价；删除 / 隐藏 / 恢复后平均分、评分人数、星级分布更新；管理员平台测评设置 / 修改 / 删除；管理员不能修改用户评分；普通用户不能设置平台测评；普通用户不能删除他人评分；审计记录与评分举报记录保存；高分榜自动生成与评分人数不足过滤；编辑推荐榜使用平台测评；平台测评计入时显示计算规则；店铺下架后从榜单移除；管理员创建 / 设置规则 / 发布 / 下架榜单；管理员不能指定第一名；帖子置顶 / 取消置顶 / 优先显示 / 置顶过期 / 隐藏帖子不能置顶 / 加精 / 隐藏 / 恢复 / 删除；权限 47–49；现有数据检查；RLS；web-view / 127.0.0.1 / localhost / 41485 扫描；三端构建；`/health`；`/api/shops`；`/api/rankings` | `cd server && PATH=/usr/lib/postgresql/16/bin:$PATH DB_HOST=127.0.0.1 DB_PORT=5432 DB_USER=postgres DB_PASSWORD=postgres DB_NAME=campus_food_v090_test API_BASE=http://127.0.0.1:3100 python3 scripts/acceptance-v0_9_0.py` |
| `server/scripts/rls-v0_9_0-test.py` | 43 项 | 自建临时库 + 模拟 Supabase `auth` 角色：游客只读公开 active 评分、游客不可写；登录用户评分归属 / 重复 / 半星 / 范围 / 越权修改删除；评分状态列权限；平台测评权限；管理员审核与审计；普通用户伪造审计 / 操作日志被拒；`can_rate` 限制；评分举报权限（可举报他人公开 active 评分，不能举报自己 / 隐藏评分）；帖子置顶 / 加精 / 隐藏字段保护；公开过滤 | `cd server && PATH=/usr/lib/postgresql/16/bin:$PATH DB_HOST=127.0.0.1 DB_PASSWORD=postgres python3 scripts/rls-v0_9_0-test.py` |

### 测试结果（最近一次运行）

- `acceptance-v0_9_0.py`：**61 项通过，0 失败**（含 server build、admin build、app build:h5、app build:app 通过）
- `rls-v0_9_0-test.py`：**43 项通过，0 失败**
- `rls-v0_8_0-test.py` 回归：**47 项通过，0 失败**
- 本地数据库：`campus_food_v090_test` 由旧版 schema + seed + 既有 profile / 店铺 / 旧榜单 / 帖子 / 评论 / 旧评价 / favorites 先备份再升级，迁移连续执行两次成功，旧数据行数保持不变；`campus_food_v090_fresh` 直接执行最新 `schema.sql` 成功
- 红线扫描范围：`app/src`、`admin/src`、`app/dist/build/{h5,app}`、`admin/dist`；未发现 `<web-view>` 标签、未将 `127.0.0.1` / `localhost` / `41485` 作为正式接口地址（`app/dist` 中 `uni-web-view` 为 UniApp 运行时内置组件名、`admin/dist` 中第三方库包含 `localhost` 字符串，均非项目页面或接口配置，详见 `docs/deploy-status-v0.9.0.md`）

## 四（续）、测试记录

| 项目 | 内容 |
|---|---|
| 测试版本 | `v0.2.0-test` |
| 自测日期 | 2026-12-28 |
| 自测环境 | Ubuntu 22.04 / Node 22 / Chromium（无头）/ PostgreSQL 16（Docker）；Android 真机与云打包需在 HBuilderX 中执行 |
| 自测结果 | 后端 82 项断言通过；用户端 H5 22 项端到端断言通过；管理后台 25 个功能点通过；生产模式验证 Swagger 开关、CORS 白名单、HTTPS 上传地址、`MAX_FILE_SIZE` 与 403 角色校验通过；H5 生产构建通过且拒绝 HTTP；`npm run build:app` 通过，App 产物无 `web-view` / `localhost` / `127.0.0.1` / `41485`；HBuilderX 云打包因 `user not login` 未产出 APK；Android 真机安装待执行 |
| 测试人 | 待填写 |
| 真机通过 / 失败用例数 | 待填写 |
| 遗留问题 | 待填写 |

## 六、v0.9.2 消息与测试账号删除验证（2026-12-29）

- **本地端到端**：消息分类（互动 / 站内短信 / 私信）、未读统计与全部已读、`GET /api/notifications/:id` 本人可读 / 他人 404、通知设置锁定项返回 400、互动项可开关；店铺驳回（同原因重复驳回仅 1 条）、商家认领、举报处理、评分隐藏、评价申诉、账号禁言均生成对应站内短信且 `event_key` 去重。
- **测试账号删除**：管理员标记测试账号；正式用户存在正式内容时删除返回 400 并提示使用停用或注销；管理员账号 `canDelete = false`；干净测试账号单删与批删成功，写入 `account_deletion_logs / account_deletion_backups`（本地 3 条）；`deletion-logs` 返回管理员 / 目标账号 / 方式 / 原因 / 影响 / 时间，不返回备份内容；店铺 / 榜单 / 正式评价计数不变。
- **迁移幂等**：本地库连续执行两次 `20261230_v0_9_2_messages_test_accounts.sql` 通过，原有 `notifications / messages` 数据保留；生产迁移前备份保存至本地 `server/backups/prod-supabase-before-v0_9_2-*.json`（不提交），迁移后 `messages = 6 / shops = 15 / profiles = 12` 与备份一致。
- **构建与红线**：`server npm run build`、`admin npm run build`、`app npm run build:h5` 通过；源码无 `<web-view>`，无本地地址作为正式接口；管理后台构建产物中 `localhost` 仅来自第三方依赖字符串。
- **交付截图**：`/workspace/campus-food-map-screenshots/v2/{messages,sms-detail,unread,deletion-confirm}.png`。

## 七、v0.9.3 社区投票举报验证（2026-12-29）

- **权限与校验**：游客创建投票 / 投票 / 提交举报均返回 `401`；普通用户访问 `/api/admin/poll-reports`、删除 / 隐藏接口返回 `403`；未登录访问管理接口返回 `401`；提交举报附带 `status / handleNote / handledBy` 等字段返回 `400`；`reasonType = other` 未填说明返回 `400`；同一用户对同一对象重复有效举报返回 `409`。
- **举报对象**：验证整个投票、投票选项、所属帖子、投票评论（关联帖子评论）四类对象均可举报；`GET /api/votes/reports/mine` 仅返回当前用户自己的举报。
- **后台处理**：验证受理（可选说明）、驳回（必填原因，空原因 `400`）、隐藏投票（必填原因，公开详情 `404`）、恢复投票（公开详情恢复 `200`）、删除投票（缺 `confirm` 返回 `400`）、删除单个选项、删除所属帖子（软下架）与影响范围接口。
- **事务与数据**：删除选项同步删除该选项投票记录；删除投票同步删除选项与投票记录，不删除所属帖子（帖子保持 `published`）；删除所属帖子仅将帖子与关联投票置为 `hidden`，不物理删除帖子、评论与历史投票；删除后 `poll_reports` 保留并标记 `resolved`，`poll_id / option_id` 置空；本地库与生产迁移前的 `posts / post_comments / shops / shop_ratings / messages` 计数一致。
- **站内短信与日志**：受理、驳回、隐藏 / 删除投票、删除选项、删除所属帖子均在事务内写入 `poll_report_result` 站内短信（含举报对象、处理结果、原因、处理时间、详情入口），进入「消息 → 站内短信」；相同动作不重复发送；`admin_operation_logs` 记录 `poll_report_accept / poll_report_reject / poll_hide / poll_restore / poll_delete / poll_option_delete / poll_post_delete`。
- **生产迁移**：迁移前备份至本地 `server/backups/prod-supabase-before-v0_9_3-20261229-195703.json`（未提交）；迁移后 `polls = 1 / poll_options = 2 / poll_votes = 2` 与旧 `votes / vote_options / vote_records` 一致；四张新表 RLS 与策略、授权均已验证（`poll_reports` 仅本人可读 / 可插入 `pending` 工单，管理员可查看更新，`anon` 无权限）。
- **构建与部署**：`server npm run build`、`admin npm run build`、`app npm run build:h5` 通过；三端已部署；源码无 `<web-view>`，无本地地址作为生产接口。
- **交付截图**：`/workspace/campus-food-map-screenshots/v3/poll-report-entry.png`、`poll-report-modal.png`、`admin-poll-reports.png`、`poll-delete-confirm.png`、`poll-report-sms.png`。

## 八、v0.9.4 性能定位与验证（2026-12-29）

- **定位数据**：`/health` 显示生产数据库 `SELECT 1` 往返 175–186ms；`/api/shops/:id` 单请求 8 条 SQL、约 1.5–2.8s；店铺列表优化前中位 1876ms；EXPLAIN ANALYZE 显示单条 SQL 0.01–0.14ms、13 次缓冲命中，`shop_ratings`/`posts` 等小表顺序扫描由优化器正确选择。
- **冷热区分**：进程启动后 60 秒内或空闲 10 分钟后首个请求标记为 cold；实测冷首请求店铺列表 3780ms → 热请求 1876ms。
- **优化验证**：店铺列表命中 30 秒缓存后外部耗时约 0.43s；店铺详情查询数 9 → 8 且评分相关查询与互动统计并行；评分汇总读取 `shop_rating_stats` 与 `shop_ratings` 实际汇总一致（3 条 active ↔ 3）。
- **权限**：`/api/admin/diagnostics/*` 未登录 401、普通用户 403（由全局守卫与 `@Roles` 保证）。
- **迁移**：迁移前备份至 `server/backups/prod-supabase-before-v0_9_4-20261229-130512.json`（未提交）；迁移后 `posts=2 / shops=17 / messages=6 / notifications=5 / poll_reports=1` 与备份一致。

## 九、v0.9.5 帖子板块验证（2026-12-30）

- **权限**：`GET /api/admin/post-boards` 未登录 401；`GET /api/post-boards` 游客 200 且只返回 `active` 板块。
- **发帖校验**：缺少 `boardId` 返回 400「板块 ID 不正确」；提交 `boardName` 返回 400（白名单拒绝）；选择停用板块返回 400「该板块已停用，请选择其他板块」；正常发帖与详情返回 `board { id, name, currentName, icon, status, isActive }`。
- **停用效果**：停用板块后公开列表不再返回该板块（剩余「探店搭子 / 求助问答 / 校园闲聊」），历史帖子仍可访问且显示原名快照；恢复后重新出现在列表。
- **删除保护**：板块存在 1 篇帖子时 `delete-impact.canDelete=false`，`DELETE` 返回 400「正在使用中，只能停用不能删除」；删除前要求 `confirm: true` 与原因。
- **迁移**：迁移前备份至 `server/backups/prod-supabase-before-v0_9_5-20261230-130740.json`（未提交）；迁移后 `posts=2 / post_comments=2 / polls=1 / shops=20 / shop_ratings=3` 保留，历史帖子写入 `board_id` 与快照；`post_boards` 已启用 RLS。
- **截图**：`/workspace/campus-food-map-screenshots/v4/{admin-boards,admin-board-edit,community-board-filter,post-board-select}.png`。

## 十、v0.9.5 板块功能续做验证（2026-12-30）

- `GET /api/posts?boardId=1` 返回该板块帖子（total=1，`board.name = 校园闲聊`）；`GET /api/admin/posts?boardId=` 支持管理端按板块筛选。
- 板块主页 `pages/community/board?id=1`：标题「校园闲聊」、1 篇帖子、切换板块 chip 为其余 3 个启用板块；未登录点击「发帖」走登录引导并保留 `boardId`。
- 构建：`server npm run build`、`admin npm run build`、`app npm run build:h5` 均通过；三端已部署。
- 截图：`/workspace/campus-food-map-screenshots/v4/board-page.png`。

## 十一、v0.9.5 板块页增强验证（2026-12-30）

- 板块主页 `pages/community/board?id=1`：标题「校园闲聊」、`1 篇公开帖子 · 1 位同学参与`、切换板块 3 个、板块内搜索框、最新 / 热门分段、首帖精选卡（`置顶` + `BOARD PICK`）、末尾「已看到全部内容」。
- 板块已停用或不存在时展示「板块不存在或已停用」并可返回社区；搜索无结果时显示「清除筛选」。
- 社区首页选中任一板块后出现「板块主页 ›」入口。
- 构建：`app npm run build:h5` 通过；H5 已部署。
- 截图：`/workspace/campus-food-map-screenshots/v4/board-page.png`、`board-page-hot.png`。

## 十二、v0.9.6 板块级发帖审核验证（2026-12-30）

- 开启「食堂测评」审核后发帖：`status=pending`，公开列表不包含，游客访问详情 404，作者本人 200 且 `status=pending`。
- 权限：普通用户调用审核接口 403；提升为管理员后 `approve` 成功 → `published`，公开列表可见，作者收到 `post_review` 站内短信（审核通过 / 原因）。
- 驳回：空原因返回 400「驳回帖子必须填写原因」；填写原因后 `status=rejected` 且 `reviewNote` 返回给作者；作者编辑内容后自动回到 `pending`。
- 审计：`admin_operation_logs` 记录 `post_approve / post_reject` 与原因。
- 迁移：迁移前备份至 `server/backups/prod-supabase-before-v0_9_6-20261230-171250.json`（未提交）；测试结束后已删除测试帖与测试账号，并关闭验证用审核开关。
