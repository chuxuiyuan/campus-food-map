# 校园食集（Campus Eats） · 后端接口测试顺序与示例请求（v0.7.0）

> 适用目录：`server/`　|　技术栈：NestJS 11 + TypeScript + TypeORM 0.3 + PostgreSQL
> 本地开发使用 PostgreSQL 16；生产使用 Supabase PostgreSQL（`DATABASE_URL` + SSL），两者表结构与行为一致。
> 约定：接口统一前缀 `/api`；除根路径 `/health` 返回 `{ "status": "ok", ... }` 外，所有 JSON 响应统一为 `{ "code": ..., "message": "...", "data": ... }`。
> 说明：本文件示例以基础流程为主；v0.3.0 店铺审核 / 榜单、v0.4.0 评价 / 投票、v0.6.0 账号与收藏、v0.7.0 社区 / 投票 / 发帖昵称、v0.8.0 私信 / 关注 / 通知 / 商家认领、v0.9.0 用户评分 / 平台测评 / 自动榜单 / 帖子管理接口的完整请求、响应与字段说明以 [`docs/api.md`](./api.md) 为准；自动化脚本为 `server/scripts/smoke-test.py`、`server/scripts/community-test.py`、`server/scripts/acceptance-v0_7_0.py`、`server/scripts/acceptance-v0_8_0.py`、`server/scripts/acceptance-v0_9_0.py`、`server/scripts/rls-test.py`、`server/scripts/rls-v0_8_0-test.py` 与 `server/scripts/rls-v0_9_0-test.py`。

## 一、启动与准备

```bash
cd server
cp .env.example .env          # 本地开发配置，填写 SUPABASE_URL / SUPABASE_ANON_KEY；.env 已被 .gitignore 忽略
# 本地无真实 Supabase 项目时另开终端：SUPABASE_JWT_SECRET=<测试密钥> node scripts/mock-supabase-auth.mjs
npm install
npm run migration:run         # 初始建表；随后按顺序执行 sql/migrations/*.sql（v0.3→v0.8，执行前先备份，可用 scripts/backup-db.sh）
npm run seed                  # 初始化 8 个分类、10 家示例店铺（v0.6 起不再创建本地管理员）
npm run start:dev             # http://localhost:3000/api，Swagger http://localhost:3000/api/docs
```

生产构建：

```bash
npm run build                 # 产物 dist/
npm run start:prod            # node dist/main.js
```

准备 shell 变量（示例地址按实际替换）：

```bash
export BASE=http://localhost:3000
export API=$BASE/api
export ADMIN_USERNAME=admin
export ADMIN_PASSWORD='<与后端启动时一致的管理员密码>'
```

## 二、接口测试顺序

按以下顺序测试，可覆盖健康检查、公开只读、鉴权、上传、CRUD、上下架与修改密码；后一步会使用前一步拿到的 ID / Token。

### 0. 健康检查（无需 Token）

```bash
curl -i $BASE/health
curl -i $API/health
```

根路径 `/health`（供 Render 探活）返回 `200`：

```json
{ "status": "ok", "service": "campus-food-map-server", "version": "0.2.0-test", "time": "2026-12-28T02:00:00.000Z" }
```

`/api/health` 返回 `200` 与统一结构：

```json
{ "code": 0, "message": "ok", "data": { "status": "ok", "service": "campus-food-map-server", "version": "0.2.0-test", "time": "2026-12-28T02:00:00.000Z" } }
```

### 1. 公开分类

```bash
curl -s $API/categories
```

预期：`code=0`，`data` 为 8 个 `active` 分类，按 `sort` 升序；停用分类不出现。

```bash
curl -s "$API/categories" | python3 -m json.tool | head -30
```

### 2. 公开店铺列表（仅 `published`）

```bash
curl -s "$API/shops?pageSize=100"
curl -s "$API/shops?keyword=黄焖鸡"
curl -s "$API/shops?categoryId=1&sort=price&order=asc&page=1&pageSize=10"
```

预期：

- `data.total=8`，只含 `status='published'` 且分类为 `active` 的店铺；
- 种子数据中的 `pending` 店铺「三食堂麻辣香锅」与 `offline` 店铺「西门手作煎饼」不出现在结果中；
- `price` / `rating` 为数字，`category` 与 `dishes` 正常返回。

### 3. 公开店铺详情与隐藏状态验证（无需 Token）

```bash
curl -i $API/shops/1
curl -s "$API/shops?keyword=三食堂麻辣香锅"       # 预期 total=0
curl -s "$API/shops?keyword=西门手作煎饼"         # 预期 total=0
```

待审核 / 已下架店铺调用 `GET /api/shops/:id` 返回 `404 {"code":404,"message":"店铺不存在或已下架","data":null}`。

### 4. 管理接口未授权校验

```bash
curl -i $API/admin/shops
curl -i $API/admin/categories
curl -i $API/admin/dashboard
curl -i -X POST $API/upload
curl -i $API/auth/profile
```

预期全部返回 `401 {"code":401,"message":"未登录或登录已过期","data":null}`。

### 5. 管理员登录并保存 Token

```bash
curl -s -X POST $API/auth/login \
  -H 'Content-Type: application/json' \
  -d "{\"username\":\"$ADMIN_USERNAME\",\"password\":\"$ADMIN_PASSWORD\"}"
```

预期 `200`，`data.admin` 仅含 `id / username / role / createdAt / updatedAt`，**不包含 `password_hash`**。保存 Token：

```bash
export TOKEN=$(curl -s -X POST $API/auth/login \
  -H 'Content-Type: application/json' \
  -d "{\"username\":\"$ADMIN_USERNAME\",\"password\":\"$ADMIN_PASSWORD\"}" \
  | python3 -c 'import sys,json; print(json.load(sys.stdin)["data"]["token"])')
export AUTH="Authorization: Bearer $TOKEN"
```

错误密码返回 `401`（不区分账号不存在与密码错误）：

```bash
curl -i -X POST $API/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"wrong-password"}'
```

### 6. 当前管理员信息

```bash
curl -s -H "$AUTH" $API/auth/profile
```

预期返回当前管理员，无 `password_hash`。

### 7. 管理后台数据概览

```bash
curl -s -H "$AUTH" $API/admin/dashboard
```

预期：`shopTotal=10`、`published=8`、`pending=1`、`offline=1`、`categoryTotal=8`；`recentShops` 为最近新增的 5 条店铺（按 `createdAt` 倒序，含 `createdAt`）。

### 8. 分类管理 CRUD

```bash
# 新增
curl -s -X POST $API/admin/categories -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"name":"接口测试分类","icon":"test","sort":50}'
```

```bash
export CAT_ID=$(curl -s -H "$AUTH" $API/admin/categories \
  | python3 -c 'import sys,json; d=json.load(sys.stdin)["data"]; print(next(c["id"] for c in d if c["name"]=="接口测试分类"))')

# 编辑为停用
curl -s -X PUT $API/admin/categories/$CAT_ID -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"name":"接口测试分类2","status":"inactive"}'

# 管理端列表（含停用分类与 shopCount）
curl -s -H "$AUTH" $API/admin/categories

# 停用后不出现在公开分类
curl -s $API/categories

# 删除空分类（仅 super_admin）
curl -s -X DELETE $API/admin/categories/$CAT_ID -H "$AUTH"
```

预期：重复分类名返回 `409`；删除仍有店铺的分类返回 `409`；普通 `admin` 删除分类返回 `403`。

### 9. 图片上传（字段名必须是 `file`）

```bash
curl -s -X POST $API/upload -H "$AUTH" \
  -F "file=@/path/to/test.jpg"
```

预期 `200`：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "url": "http://localhost:3000/uploads/202612/<uuid>.jpg",
    "filename": "202612/<uuid>.jpg",
    "size": 102400,
    "mime": "image/jpeg",
    "maxSize": 5242880
  }
}
```

约束与失败用例：

```bash
# 错误字段名（不是 file）→ 400，提示字段名应为 file
curl -i -X POST $API/upload -H "$AUTH" -F "image=@/path/to/test.jpg"

# 非图片 → 400
curl -i -X POST $API/upload -H "$AUTH" -F "file=@/path/to/note.txt"

# 超过 5MB → 413，提示“图片大小不能超过 5MB”
curl -i -X POST $API/upload -H "$AUTH" -F "file=@/path/to/over-5mb.png"

# 未登录 → 401
curl -i -X POST $API/upload -F "file=@/path/to/test.jpg"
```

仅允许 `jpg / jpeg / png / webp`，并同时校验 MIME、扩展名与文件头魔数；单文件上限默认 5MB（`MAX_FILE_SIZE` 只能调小，不能超过 5MB）；存储文件名统一使用 `YYYYMM/<uuid>.<ext>`，不采用用户原始文件名。

### 10. 店铺 CRUD 与上下架

```bash
# 新增（默认 pending）
curl -s -X POST $API/admin/shops -H "$AUTH" -H 'Content-Type: application/json' -d '{
  "name": "接口测试店铺",
  "categoryId": 1,
  "location": "测试楼一层",
  "price": 18.5,
  "rating": 4.2,
  "businessHours": "09:00-21:00",
  "tags": ["测试", "新店"],
  "description": "仅用于接口测试",
  "dishes": [
    { "name": "测试招牌菜", "price": 18.5, "description": "招牌", "sort": 0 },
    { "name": "测试小食", "price": 5, "description": "", "sort": 1 }
  ]
}'
```

```bash
export SHOP_ID=$(curl -s -H "$AUTH" "$API/admin/shops?keyword=接口测试店铺" \
  | python3 -c 'import sys,json; print(json.load(sys.stdin)["data"]["list"][0]["id"])')

# pending 时公开接口不可见
curl -i $API/shops/$SHOP_ID                    # 404
curl -s "$API/shops?keyword=接口测试店铺"       # total=0

# 管理端可见
curl -s -H "$AUTH" $API/admin/shops/$SHOP_ID

# 上架
curl -s -X PATCH $API/admin/shops/$SHOP_ID/status -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"status":"published"}'
curl -s $API/shops/$SHOP_ID                    # 200

# 编辑（dishes 传入则整体替换）
curl -s -X PUT $API/admin/shops/$SHOP_ID -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"name":"接口测试店铺（已编辑）","price":20,"rating":4.8,"dishes":[{"name":"仅一道菜","price":20}]}'

# 下架
curl -s -X PATCH $API/admin/shops/$SHOP_ID/status -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"status":"offline"}'
curl -i $API/shops/$SHOP_ID                    # 404

# 删除（级联删除菜品）
curl -s -X DELETE $API/admin/shops/$SHOP_ID -H "$AUTH"
curl -i -H "$AUTH" $API/admin/shops/$SHOP_ID   # 404
```

校验相关断言：

- 空店铺名、评分 `>5`、非法状态值 → `400`；
- 分类不存在 → `400`；
- 未带 Token → `401`；
- 公开列表 / 详情始终只返回 `published` 店铺。

### 11. 修改密码

```bash
# 原密码错误 → 400
curl -i -X POST $API/auth/change-password -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"oldPassword":"wrong","newPassword":"NewPass@123456"}'

# 新密码不合规 → 400
curl -i -X POST $API/auth/change-password -H "$AUTH" -H 'Content-Type: application/json' \
  -d "{\"oldPassword\":\"$ADMIN_PASSWORD\",\"newPassword\":\"short\"}" 

# 修改成功
curl -s -X POST $API/auth/change-password -H "$AUTH" -H 'Content-Type: application/json' \
  -d "{\"oldPassword\":\"$ADMIN_PASSWORD\",\"newPassword\":\"NewPass123456\"}"

# 用新密码登录
curl -s -X POST $API/auth/login -H 'Content-Type: application/json' \
  -d "{\"username\":\"$ADMIN_USERNAME\",\"password\":\"NewPass123456\"}" 
```

新密码需 8–64 位且同时包含字母与数字；密码以 bcrypt 哈希保存。修改后旧 Token 在过期前仍有效，前端应在修改成功后清理 Token 并要求重新登录。测试完成后可再次调用把密码改回。

### 12. 数据导入导出（可选）

```bash
curl -s -H "$AUTH" $API/admin/data/export
curl -s -X POST $API/admin/data/import -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"shops":[{"name":"导入测试店铺","category":"小吃","price":9.9,"rating":3.9,"status":"published"}],"overwrite":true}'
```

### 13. Swagger 文档

```bash
curl -I $BASE/api/docs
curl -s $BASE/api/docs-json | head -c 200
curl -I $BASE/docs              # 302 -> /api/docs
```

Swagger UI 可右上角 Authorize 输入登录返回的 Token 调试所有管理接口。`SWAGGER_ENABLED=false` 时文档关闭（`/api/docs` 返回 404）；非生产环境默认开启，生产默认关闭。

### 14. 自动化冒烟测试

后端运行在 `3000` 端口且数据库为刚初始化状态时：

```bash
ADMIN_USERNAME=admin ADMIN_PASSWORD='<后端管理员密码>' npm run test:e2e
```

当前脚本共 **82 项断言**，覆盖：根路径 `/health` 与 `/api/health`、未知路由 404、公开分类与店铺、搜索/筛选/排序/分页、未授权 `401`、登录与 JWT、`password_hash` 不泄露、分类 CRUD、店铺 CRUD 与上下架、数据概览（含最近新增）、PNG/JPG/WEBP 上传、安全唯一文件名、错误字段名、伪造魔数、5MB 限制、导入导出、修改密码与 Swagger（`/api/docs`）。脚本会临时创建并清理测试数据，建议在测试库执行。

### 15. 评价与投票接口（v0.4.0）

```bash
# 公开：店铺评价列表（仅展示 published，分页）
curl -s "$API/shops/1/reviews?page=1&pageSize=5"

# 公开：提交评价（deviceId 需匹配 ^[A-Za-z0-9_-]{8,64}$；同一设备对同一店铺每个自然日限 1 条）
curl -s -X POST $API/shops/1/reviews -H 'Content-Type: application/json' \
  -d '{"deviceId":"demo_device_0001","nickname":"同学甲","rating":5,"content":"出餐快，分量足。"}'

# 公开：人气投票 / 取消今日投票（同一设备每店每天 1 票，重复投 400）
curl -s -X POST $API/shops/1/vote -H 'Content-Type: application/json' -d '{"deviceId":"demo_device_0001"}'
curl -s -X DELETE "$API/shops/1/vote?deviceId=demo_device_0001"

# 公开：店铺详情带 deviceId 时返回 hasVotedToday
curl -s "$API/shops/1?deviceId=demo_device_0001"

# 管理（JWT）：评价列表 / 隐藏与恢复 / 回复与清空回复 / 删除
curl -s -H "$AUTH" "$API/admin/reviews?page=1&pageSize=10&status=published&rating=5&keyword=出餐"
curl -s -X PATCH $API/admin/reviews/1/status -H "$AUTH" -H 'Content-Type: application/json' -d '{"status":"hidden"}'
curl -s -X PUT $API/admin/reviews/1/reply -H "$AUTH" -H 'Content-Type: application/json' -d '{"reply":"感谢反馈！"}'
curl -s -X PUT $API/admin/reviews/1/reply -H "$AUTH" -H 'Content-Type: application/json' -d '{"reply":""}'
curl -s -X DELETE $API/admin/reviews/1 -H "$AUTH"

# 管理（JWT）：投票统计（全站汇总 + 店铺排名；keyword 只过滤 list）
curl -s -H "$AUTH" "$API/admin/votes/stats?keyword=食堂"
```

- 店铺非 `published` 或分类非 `active` 时，公开评价 / 投票 / 详情接口统一返回 404「店铺不存在或已下架」；公开响应不含 `deviceId`、`status`，管理端 `deviceId` 脱敏为「首 4 + `****` + 末 4」。
- 自动化验收：v0.4.0 共 29 项（评价 16 + 投票 10 + 全局 3），逐项覆盖与结果见 `docs/deploy-status-v0.4.0.md`。

## 三、快速排障

| 现象 | 排查 |
|---|---|
| `npm run start:dev` 连接数据库失败 | 确认 PostgreSQL 已启动（`docker compose up -d postgres`）且 `.env` 的 `DB_*` 正确 |
| 401 | Token 是否过期、请求头是否为 `Authorization: Bearer <token>` |
| 公开列表为空 / 只有示例数据 | 是否执行 `npm run seed`；店铺是否已 `PATCH .../status` 为 `published`；分类是否为 `active` |
| 上传 413 | 单文件超过 5MB；检查反向代理（Render / Nginx）请求体上限 |
| 上传 400 且提示格式不符 | 字段名必须为 `file`；仅允许真实 JPG/JPEG/PNG/WEBP，且要同时匹配扩展名与 MIME |
| 生产环境上传 500 | 必须配置 `PUBLIC_BASE_URL` 或使用 Render 自动注入的 `RENDER_EXTERNAL_URL`，且不能为 `localhost` / `127.0.0.1` |
| 管理接口 403 | 当前账号角色不足（例如删除分类仅 `super_admin`） |


## 附：v0.6.0 账号 / 提交 / 审核 / 收藏测试流程（简化）

```bash
# 1. 注册普通用户并登录（返回 session.accessToken 与 user）
curl -s -X POST "$API/auth/register" -H 'Content-Type: application/json' \
  -d '{"email":"student@campus.edu","password":"Campus1234","nickname":"测试同学"}'
curl -s -X POST "$API/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"student@campus.edu","password":"Campus1234"}'
export USER_TOKEN='<accessToken>'

# 2. 未登录提交应返回 401；登录后提交进入 pending
curl -s -X POST "$API/shops" -H 'Content-Type: application/json' \
  -d '{"name":"测试店铺","categoryId":1,"location":"一食堂"}'
curl -s -X POST "$API/shops" -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"测试店铺","categoryId":1,"location":"一食堂"}'

# 3. 我的提交（仅本人可见）与公开列表（不含 pending）
curl -s "$API/shops/my-submissions" -H "Authorization: Bearer $USER_TOKEN"
curl -s "$API/shops?keyword=测试店铺"

# 4. 收藏与云端同步
curl -s -X POST "$API/favorites" -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' -d '{"shopId":1}'
curl -s -X PUT "$API/favorites/sync" -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' -d '{"shopIds":[1,2]}'
curl -s "$API/favorites" -H "Authorization: Bearer $USER_TOKEN"

# 5. 管理员账号需先在数据库配置：UPDATE profiles SET role='super_admin' WHERE id='<uuid>';
curl -s -X POST "$API/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"admin@campus.edu","password":"Admin1234"}'
export ADMIN_TOKEN='<admin accessToken>'
curl -s "$API/admin/shops?status=pending" -H "Authorization: Bearer $ADMIN_TOKEN"           # 200
curl -s "$API/admin/shops?status=pending" -H "Authorization: Bearer $USER_TOKEN"            # 403
curl -s -X PATCH "$API/admin/shops/45/approve" -H "Authorization: Bearer $ADMIN_TOKEN"      # 通过
curl -s -X PATCH "$API/admin/shops/46/reject" -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' -d '{"reviewNote":"图片不清晰"}'

# 6. 退出登录（撤销云端会话，refreshToken 失效）
curl -s -X POST "$API/auth/logout" -H "Authorization: Bearer $USER_TOKEN"
```

自动化：`ADMIN_EMAIL=admin@campus.edu ADMIN_PASSWORD=Admin1234 npm run test:e2e`；RLS：`python3 scripts/rls-test.py`。

## 附：v0.8.0 私信 / 关注 / 通知 / 商家认领测试流程（简化）

```bash
# 1. 游客拦截（均返回 401）
curl -s -X POST "$API/users/<user2_id>/follow"
curl -s -X POST "$API/conversations" -H 'Content-Type: application/json' -d '{"userId":"<user2_id>"}'
curl -s -X POST "$API/shop-claims" -H 'Content-Type: application/json' -d '{"shopId":1,"contact":"微信 demo","reason":"我是店主"}'

# 2. 登录用户 A 发起会话、发消息（不能给自己发）
curl -s -X POST "$API/conversations" -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' -d '{"userId":"<user2_id>"}'
curl -s -X POST "$API/conversations/1/messages" -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' -d '{"content":"同学你好，请问这家还营业吗？"}'
curl -s "$API/conversations" -H "Authorization: Bearer $USER_TOKEN"
curl -s "$API/conversations/1/messages?page=1&pageSize=20" -H "Authorization: Bearer $USER_TOKEN"
curl -s -X PATCH "$API/messages/1/read" -H "Authorization: Bearer $USER_TOKEN"

# 3. 关注 / 取关 / 公开主页与列表
curl -s -X POST "$API/users/<user2_id>/follow" -H "Authorization: Bearer $USER_TOKEN"
curl -s "$API/users/<user2_id>" 
curl -s "$API/users/<user2_id>/followers"
curl -s "$API/users/<user2_id>/following"
curl -s "$API/users/<user2_id>/posts"
curl -s "$API/posts?feed=following" -H "Authorization: Bearer $USER_TOKEN"
curl -s "$API/notifications" -H "Authorization: Bearer $USER_TOKEN"
curl -s -X DELETE "$API/users/<user2_id>/follow" -H "Authorization: Bearer $USER_TOKEN"

# 4. 商家认领与管理员审核
curl -s -X POST "$API/shop-claims" -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' -d '{"shopId":1,"contact":"13800000000","reason":"店主本人"}'
curl -s "$API/shop-claims/mine" -H "Authorization: Bearer $USER_TOKEN"
curl -s "$API/admin/shop-claims?status=pending" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s -X PATCH "$API/admin/shop-claims/1/approve" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s -X PATCH "$API/admin/shop-claims/1/reject" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reviewNote":"资料不符"}'
curl -s -X PATCH "$API/admin/shop-claims/1/revoke" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s -X PATCH "$API/shops/1" -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' -d '{"location":"一食堂二楼"}'

# 5. 社区增强与管理端
curl -s "$API/posts?category=food&sort=hot"
curl -s -X PATCH "$API/admin/posts/1/pin" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"pinned":true}'
curl -s -X PATCH "$API/admin/posts/1/feature" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"featured":true}'
curl -s "$API/admin/reports?targetType=message" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s "$API/admin/follows" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s "$API/admin/dashboard" -H "Authorization: Bearer $ADMIN_TOKEN"
```

自动化验收：`cd server && DB_HOST=127.0.0.1 DB_PASSWORD=postgres DB_NAME=campus_food_v080_test API_BASE=http://127.0.0.1:3100 python3 scripts/acceptance-v0_8_0.py`；v0.8 RLS：`cd server && DB_HOST=127.0.0.1 DB_PASSWORD=postgres python3 scripts/rls-v0_8_0-test.py`。

## 附：v0.9.0 评分 / 平台测评 / 自动榜单 / 帖子管理测试流程（简化）

```bash
# 1. 游客查看评分、汇总、平台测评与公开榜单（均 200）
curl -s "$API/shops/1/ratings"
curl -s "$API/shops/1/rating-summary"
curl -s "$API/shops/1/admin-rating"
curl -s "$API/rankings"
curl -s "$API/rankings/<ranking_id>/items"

# 2. 游客不能评分 / 修改评分（401）；前端不得提交 rating / ranking / author_name（400）
curl -s -X POST "$API/shops/1/ratings" -H 'Content-Type: application/json' -d '{"score":4.5,"review":"好吃"}'
curl -s -X POST "$API/shops/1/ratings" -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' -d '{"score":4.5,"rating":5}'
curl -s -X POST "$API/shops/1/ratings" -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' -d '{"score":4.5,"review":"分量足"}'
curl -s -X POST "$API/shops/1/ratings" -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' -d '{"score":4.0,"review":"重复提交应 409"}'
curl -s -X PATCH "$API/shops/1/ratings" -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' -d '{"score":5,"review":"修改评价"}'
curl -s -X DELETE "$API/shops/1/ratings" -H "Authorization: Bearer $USER_TOKEN"

# 3. 管理员平台测评（必须填写 reason）
curl -s -X POST "$API/admin/shops/1/admin-rating" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"score":4.5,"comment":"平台测评","reason":"实地走访"}'
curl -s -X PATCH "$API/admin/shops/1/admin-rating" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"score":4.0,"reason":"复核"}'
curl -s -X DELETE "$API/admin/shops/1/admin-rating" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"撤销测评"}'

# 4. 管理员恶意评分处理与审计（隐藏 / 恢复 / 删除均需 reason；普通用户 403、未登录 401）
curl -s "$API/admin/ratings?status=active" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s -X PATCH "$API/admin/ratings/<rating_id>/hide" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"疑似刷分"}'
curl -s -X PATCH "$API/admin/ratings/<rating_id>/restore" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"误处理恢复"}'
curl -s -X DELETE "$API/admin/ratings/<rating_id>" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"恶意评分"}'
curl -s "$API/admin/ratings/<rating_id>/audit" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s "$API/admin/shops/1/rating-audit" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s "$API/admin/ratings/stats" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s -X PATCH "$API/admin/users/<user_id>/rating-permission" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"canRate":false,"reason":"严重违规"}'
curl -s "$API/admin/operation-logs?page=1&pageSize=20" -H "Authorization: Bearer $ADMIN_TOKEN"

# 5. 自动榜单：创建 / 规则 / 预览 / 发布 / 下架（禁止手工指定第一名；自动榜单 items 接口 400）
curl -s -X POST "$API/admin/rankings" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"title":"高分榜","type":"high_score","ruleConfig":{"minRatingCount":2,"limit":10,"includeAdminRating":true,"userWeight":0.7,"adminWeight":0.3}}'
curl -s -X PATCH "$API/admin/rankings/<id>" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"ruleConfig":{"minRatingCount":3,"limit":5}}'
curl -s "$API/admin/rankings/<id>/preview" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s -X POST "$API/admin/rankings/<id>/publish" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"发布高分榜"}'
curl -s -X POST "$API/admin/rankings/<id>/offline" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"下架调整"}'

# 6. 帖子管理：查看全部 / 隐藏 / 恢复 / 置顶（有效期）/ 取消置顶 / 加精 / 删除
curl -s "$API/admin/posts?page=1&pageSize=20" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s -X POST "$API/admin/posts/1/pin" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"expiresInDays":7,"reason":"置顶一周"}'
curl -s -X DELETE "$API/admin/posts/1/pin" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s -X POST "$API/admin/posts/1/feature" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"优质内容"}'
curl -s -X DELETE "$API/admin/posts/1/feature" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s -X PATCH "$API/admin/posts/1/hide" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s -X PATCH "$API/admin/posts/1/restore" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s -X DELETE "$API/admin/posts/1" -H "Authorization: Bearer $ADMIN_TOKEN"
```

# 7. 后台用户管理（全部管理员；未登录 401 / 普通用户 403；写操作 reason 必填）
curl -s "$API/admin/users?keyword=同学&status=active&page=1&pageSize=20" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s "$API/admin/users/<user_id>" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s "$API/admin/users/<user_id>/posts" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s "$API/admin/users/<user_id>/comments" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s "$API/admin/users/<user_id>/ratings" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s "$API/admin/users/<user_id>/reports" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s "$API/admin/users/<user_id>/audit" -H "Authorization: Bearer $ADMIN_TOKEN"
curl -s -X PATCH "$API/admin/users/<user_id>/rating-permission" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"ratingAllowed":false,"reason":"严重违规"}'
curl -s -X PATCH "$API/admin/users/<user_id>/mute" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"durationDays":3,"reason":"扰乱社区"}'
curl -s -X PATCH "$API/admin/users/<user_id>/unmute" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"申诉通过"}'
curl -s -X PATCH "$API/admin/users/<user_id>/ban" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"多次违规"}'
curl -s -X PATCH "$API/admin/users/<user_id>/unban" -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"reason":"解除封禁"}'
```

自动化验收：`cd server && PATH=/usr/lib/postgresql/16/bin:$PATH DB_HOST=127.0.0.1 DB_PORT=5432 DB_USER=postgres DB_PASSWORD=postgres DB_NAME=campus_food_v090_test API_BASE=http://127.0.0.1:3100 python3 scripts/acceptance-v0_9_0.py`；v0.9 RLS：`cd server && PATH=/usr/lib/postgresql/16/bin:$PATH DB_HOST=127.0.0.1 DB_PASSWORD=postgres python3 scripts/rls-v0_9_0-test.py`。
