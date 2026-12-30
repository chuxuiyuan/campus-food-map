# 校园食集（Campus Eats） · REST API 清单（v0.9.0）

> 基础前缀：`/api`　|　文档：Swagger UI `/api/docs`（旧 `/docs` 302 跳转；OpenAPI JSON `/api/docs-json`）；是否开放由 `SWAGGER_ENABLED` 控制，非生产默认开启、生产默认关闭
> 健康检查：`GET /health`（根路径，云平台探活）返回 `{ status: 'ok', service, version, time }`；`GET /api/health` 返回统一响应 `{ code, message, data }`，`data` 内含 `{ status, service, version, time }`；v0.9.0 起 `version` 为 `"0.9.0"`
> 接口测试顺序与完整 curl 示例：[`docs/api-testing.md`](./api-testing.md)
> 鉴权（v0.6.0，方案 A）：用户与管理员统一使用 **Supabase Auth** 邮箱密码登录，接口使用 `Authorization: Bearer <Supabase access token>`；后端校验 Supabase JWT（HS256 密钥或 JWKS 非对称公钥）并按 `profiles.role` 判断管理员角色
> 字段校验：`class-validator` DTO（`whitelist: true`、`forbidNonWhitelisted: true`，传入未声明字段直接 400）
> 数据库结构、审核状态机、评价与投票表结构与迁移 SQL：[`docs/database.md`](./database.md)

## 一、约定

### 1. 统一响应

```json
{ "code": 0, "message": "ok", "data": {} }
```

错误（`code` 等于 HTTP 状态码，`data` 恒为 `null`，`message` 为可直接展示的中文说明；不返回内部堆栈、SQL、文件路径、管理员密码哈希或 JWT 密钥）：

```json
{ "code": 401, "message": "未登录或登录已过期", "data": null }
```

| `code` | HTTP | 含义 |
|---|---|---|
| `0` | 200 / 201 | 成功 |
| `400` | 400 | 参数校验失败、业务状态不允许（如重复添加榜单店铺、发布校验未通过、驳回原因为空、同一设备同店当日重复评价 / 投票） |
| `401` | 401 | 未携带 Token、Token 无效或过期、密码错误 |
| `403` | 403 | 已登录但角色权限不足 |
| `404` | 404 | 资源不存在，或公开接口访问了未上架店铺 / 未发布榜单 |
| `409` | 409 | 唯一键冲突（用户名、分类名）、分类仍被店铺使用，或重复提交导致冲突 |
| `413` | 413 | 上传文件超过大小上限（默认/最大 5MB，可由 `MAX_FILE_SIZE` 调小） |
| `429` | 429 | 触发限流（全局 120 次/分钟，登录 10 次/分钟） |
| `500` | 500 | 服务器内部错误（生产环境仅返回通用提示，不泄露内部信息） |

### 2. 分页

请求：`page`（默认 1，≥1）、`pageSize`（默认 10，1–100）。
响应 `data`：

```json
{ "list": [], "total": 0, "page": 1, "pageSize": 10, "totalPages": 0 }
```

### 3. 时间与数值

- 时间：ISO 8601（`2026-12-28T00:00:00.000Z`）
- `price` / `rating`：响应为 `number`（TypeORM `numeric` 字符串转数字）
- 管理端写操作不返回密码哈希；任何接口均不返回密码哈希、Supabase `anon / service_role` key、`SUPABASE_JWT_SECRET`、堆栈信息

### 4. 状态枚举

| 资源 | 字段 | 取值 | 说明 |
|---|---|---|---|
| 店铺 `shops` | `status` | `pending` 待审核 / `published` 已通过（公开） / `rejected` 已驳回 / `offline` 已下架 | 新增店铺固定 `pending`；公开接口只返回 `published` 且分类 `active` 的店铺 |
| 榜单 `rankings` | `status` | `draft` 草稿 / `published` 已发布（公开） / `offline` 已下线 | 公开接口只返回 `published` |
| 分类 `categories` | `status` | `active` 启用 / `inactive` 停用 | 公开接口只返回 `active` |
| 评价 `reviews` | `status` | `published` 展示中 / `hidden` 已隐藏 | 用户提交后默认 `published`；仅 `published` 出现在公开评价列表与统计中 |
| 投票 `votes` | — | 每设备每店每日 1 票 | 以 `(shop_id, device_id, vote_date)` 唯一约束兜底；`vote_date` 按 Asia/Shanghai 自然日 |
| 评分 `shop_ratings` | `status` | `active` 正常 / `hidden` 已隐藏 / `deleted` 已删除（可恢复） | v0.9.0；公开列表与统计仅计入 `active`；隐藏 / 删除必须填写原因并写入审计 |
| 榜单 `rankings` | `type` | `high_score` 高分榜 / `popular` 人气榜 / `recent_good` 好评榜 / `editor_pick` 编辑推荐榜 / `manual` 历史手工榜 | v0.9.0 起禁止新建 `manual`，自动榜单由后端实时计算排名 |

## 二、公开接口（只读，无需 Token）

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/health` | 公开 | 根路径健康检查（平台探活），返回 `{ status: 'ok', service, version, time }` |
| GET | `/api/health` | 公开 | 健康检查，返回统一结构，`data` 为 `{ status, service, version, time }` |
| GET | `/api/categories` | 公开 | 启用分类（`status='active'`），按 `sort` 升序 |
| GET | `/api/shops` | 公开 | 只返回 `status='published'` 且分类 `active` 的店铺；支持搜索、分类、排序、分页 |
| GET | `/api/shops/:id` | 公开 | 仅 `published` 且分类 `active` 的店铺详情（含 `dishes`）；否则 404 |
| GET | `/api/rankings` | 公开 | 只返回 `status='published'` 的榜单；分页，支持 `sortBy=sort\|latest` |
| GET | `/api/rankings/:id` | 公开 | 仅 `published` 榜单详情，含公开可见的店铺条目（按 `ranking_items.sort` 升序）；否则 404 |
| GET | `/api/shops/:id/reviews` | 公开 | 已上架店铺的展示中评价（分页，按提交时间倒序），返回平均评分与评价总数；非上架店铺 404 |
| POST | `/api/shops/:id/reviews` | 公开 | 提交评价（`deviceId`、`rating` 1–5、`content` 1–300 字、`nickname` 可选）；同设备同店当日只能 1 条；非上架店铺 404 |
| POST | `/api/shops/:id/vote` | 公开 | 为店铺投票（`deviceId`）；同设备同店当日只能 1 票，重复 400；返回最新票数与 `hasVotedToday` |
| DELETE | `/api/shops/:id/vote?deviceId=...` | 公开 | 取消当日投票（未投过 404）；取消后可重新投票 |
| POST | `/api/shops` | 公开 | 用户端上传店铺：固定 `status=pending`（待审核），`source=user`；同设备 10 分钟最多 5 次，超出 429 |
| GET | `/api/shops/my-submissions?deviceId=...` | 公开 | 我的提交记录（按设备标识）：含审核状态，被驳回的返回 `reviewNote` |
| POST | `/api/upload/public` | 公开 | 用户端上传封面图片（`multipart/form-data`，字段名 `file`，最大 5MB）；同一 IP 10 分钟最多 10 张，超出 429 |

### GET `/api/shops`

| 参数 | 类型 | 说明 |
|---|---|---|
| `keyword` | string | 模糊匹配 店名 / 位置 / 菜品名 / 标签 / 简介 |
| `categoryId` | int | 分类 ID |
| `sort` | enum | `default`（创建时间倒序）/ `rating` / `price` |
| `order` | enum | `asc` / `desc`（默认 `desc`；`default` 排序忽略） |
| `page` / `pageSize` | int | 默认 1 / 10，最大 100 |

示例：`GET /api/shops?keyword=黄焖鸡&categoryId=1&sort=price&order=asc&page=1&pageSize=10`

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "list": [
      {
        "id": 1,
        "name": "一食堂黄焖鸡",
        "categoryId": 1,
        "category": { "id": 1, "name": "快餐", "icon": "🍚" },
        "location": "一食堂一楼",
        "price": 12,
        "rating": 4.5,
        "businessHours": "10:00-20:00",
        "tags": ["下饭", "鸡肉"],
        "description": "分量比较足",
        "imageUrl": "",
        "status": "published",
        "dishes": [{ "id": 1, "name": "黄焖鸡", "price": 12, "description": "", "sort": 0 }],
        "voteCount": 3,
        "todayVoteCount": 1,
        "reviewCount": 2,
        "reviewAvg": 4.5,
        "createdAt": "2026-12-28T00:00:00.000Z",
        "updatedAt": "2026-12-28T00:00:00.000Z"
      }
    ],
    "total": 1,
    "page": 1,
    "pageSize": 10,
    "totalPages": 1
  }
}
```

> 公开响应**不包含**审核字段（`reviewNote` / `reviewedAt` / `reviewedBy`）；`pending`、`rejected`、`offline` 状态的店铺对公开接口完全不可见。v0.4.0 起公开列表与详情额外返回互动统计：`voteCount`（累计票数）、`todayVoteCount`（今日票数）、`reviewCount`（展示中评价数）、`reviewAvg`（展示中评价平均分，保留一位小数）。

### GET `/api/shops/:id`

- `published` 且分类 `active` → 返回店铺对象（含 `category`、`dishes` 与 `voteCount`、`todayVoteCount`、`reviewCount`、`reviewAvg`）
- `pending` / `rejected` / `offline` / 分类停用 / 不存在 → `404 {"code":404,"message":"店铺不存在或已下架","data":null}`
- 可选 query `deviceId`（8–64 位字母、数字、下划线或连字符）：传入且格式合法时额外返回 `hasVotedToday`（当前设备今日是否已为该店铺投票）；未传或格式非法时省略该字段

### GET `/api/rankings`

| 参数 | 类型 | 说明 |
|---|---|---|
| `page` / `pageSize` | int | 默认 1 / 10，最大 100 |
| `sortBy` | enum | `sort`（默认，按 `sort` 降序、再按 `created_at` 降序、`id` 降序）/ `latest`（按 `created_at` 降序、`id` 降序） |

- 仅返回 `status='published'` 的榜单；`draft` / `offline` 不会出现。
- `itemCount` 为该榜单中**公开可见**的店铺数量（`published` 且分类 `active`）。

示例：`GET /api/rankings?page=1&pageSize=10&sortBy=sort`

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "list": [
      {
        "id": 1,
        "title": "本周校园人气榜",
        "coverImage": "",
        "description": "本周同学们最常点的 5 家窗口",
        "status": "published",
        "sort": 100,
        "itemCount": 3,
        "createdAt": "2026-12-28T00:00:00.000Z",
        "updatedAt": "2026-12-28T00:00:00.000Z"
      }
    ],
    "total": 1,
    "page": 1,
    "pageSize": 10,
    "totalPages": 1
  }
}
```

### GET `/api/rankings/:id`

- 仅 `status='published'` 可访问；`draft` / `offline` / 不存在 → `404 {"code":404,"message":"榜单不存在或未发布","data":null}`
- `items` 仅包含 `shop.status='published'` 且分类 `active` 的条目，按 `ranking_items.sort` 升序、`id` 升序；不返回店铺的审核字段
- `itemCount` 等于公开可见的 `items.length`

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "id": 1,
    "title": "本周校园人气榜",
    "coverImage": "",
    "description": "本周同学们最常点的 5 家窗口",
    "status": "published",
    "sort": 100,
    "itemCount": 2,
    "createdAt": "2026-12-28T00:00:00.000Z",
    "updatedAt": "2026-12-28T00:00:00.000Z",
    "items": [
      {
        "id": 10,
        "rankingId": 1,
        "shopId": 1,
        "reason": "分量足、出餐快，学生党首选",
        "sort": 1,
        "createdAt": "2026-12-28T00:00:00.000Z",
        "updatedAt": "2026-12-28T00:00:00.000Z",
        "shop": {
          "id": 1,
          "name": "一食堂黄焖鸡",
          "categoryId": 1,
          "category": { "id": 1, "name": "快餐", "icon": "🍚" },
          "location": "一食堂一楼",
          "price": 12,
          "rating": 4.5,
          "businessHours": "10:00-20:00",
          "tags": ["下饭", "鸡肉"],
          "description": "分量比较足",
          "imageUrl": "",
          "status": "published",
          "createdAt": "2026-12-28T00:00:00.000Z",
          "updatedAt": "2026-12-28T00:00:00.000Z"
        }
      }
    ]
  }
}
```


### GET `/api/shops/:id/reviews`

| 参数 | 类型 | 说明 |
|---|---|---|
| `page` / `pageSize` | int | 默认 1 / 10，最大 100（App 端每页 5 条） |

- 仅 `published` 且分类 `active` 的店铺可访问，否则 `404 {"code":404,"message":"店铺不存在或已下架","data":null}`
- 仅返回 `status='published'`（展示中）的评价，按 `created_at` 倒序、`id` 倒序；公开响应不包含 `deviceId`、`status` 等管理字段

示例：`GET /api/shops/1/reviews?page=1&pageSize=5`

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "list": [
      {
        "id": 12,
        "shopId": 1,
        "nickname": "干饭小王",
        "rating": 5,
        "content": "分量很足，出餐也快，下次还会来。",
        "reply": "感谢支持，欢迎常来！",
        "repliedAt": "2026-12-28T02:00:00.000Z",
        "createdAt": "2026-12-28T01:30:00.000Z",
        "updatedAt": "2026-12-28T01:30:00.000Z"
      }
    ],
    "total": 1,
    "page": 1,
    "pageSize": 5,
    "totalPages": 1,
    "averageRating": 5,
    "reviewCount": 1
  }
}
```

### POST `/api/shops/:id/reviews`（需登录，v0.7.0 起）

> v0.7.0 起「评论 / 投票 / 收藏」均需登录，未登录调用返回 401；公开读取评价列表仍无需 Token。

请求体：

```json
{
  "deviceId": "d_lz3k9a1x7f2c9q0",
  "nickname": "干饭小王",
  "rating": 5,
  "content": "分量很足，出餐也快，下次还会来。"
}
```

| 字段 | 规则 |
|---|---|
| `deviceId` | 必填，8–64 位字母 / 数字 / 下划线 / 连字符（客户端匿名设备标识，服务端不对外返回） |
| `nickname` | 可选，≤20 字符；去除首尾空白后为空时使用 `匿名同学` |
| `rating` | 必填，1–5 的整数 |
| `content` | 必填，去除首尾空白后 1–300 字 |

- 仅已上架店铺可评价，否则 `404 店铺不存在或已下架`
- 同一 `deviceId` 对同一店铺每天（Asia/Shanghai 自然日）只能提交 1 条评价，重复返回 `400 {"code":400,"message":"今天已经评价过这家店铺了，明天再来吧","data":null}`
- 校验失败（缺字段、字段类型错误、评分越界、内容为空或超长、传入未声明字段如 `status`）返回 400；成功返回创建后的公开评价对象（`reply` 为空字符串、`repliedAt` 为 `null`），默认状态 `published` 立即展示

### POST `/api/shops/:id/vote`（需登录，v0.7.0 起）

请求体：

```json
{ "deviceId": "d_lz3k9a1x7f2c9q0" }
```

- `deviceId` 规则同上；其余字段不允许（400）
- 仅已上架店铺可投票，否则 `404 店铺不存在或已下架`
- 同一 `deviceId` 对同一店铺每天只能投 1 票：重复（含并发重复）返回 `400 {"code":400,"message":"今天已经为这家店铺投过票了","data":null}`
- 成功响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": { "shopId": 1, "voteCount": 3, "todayVoteCount": 2, "hasVotedToday": true }
}
```

### DELETE `/api/shops/:id/vote?deviceId=...`（需登录，v0.7.0 起）

- `deviceId` 通过 query 传入（必填，格式同上）；仅取消**当天**对该店铺的投票
- 未投过票 / 已取消 → `404 {"code":404,"message":"今天还没有为这家店铺投票","data":null}`
- 成功返回 `{ shopId, voteCount, todayVoteCount, hasVotedToday: false }`；取消后可重新投票

### POST `/api/shops`（用户端上传店铺，需登录）

需携带 `Authorization: Bearer <Supabase access token>`（未登录 401）。提交的新店铺**固定为 `pending`（待审核）**，不会出现在任何公开接口；`source` 记为 `user`，`submitted_by` 记录当前登录用户 ID，管理员可在后台看到提交用户昵称。

| 字段 | 类型 | 必填 | 校验 |
|---|---|---|---|
| `name` | string | 是 | 店铺名称，1–100 字符 |
| `categoryId` | int | 是 | 分类 ID，必须是 `active` 分类，否则 400 |
| `location` | string | 是 | 位置，1–200 字符 |
| `price` | number | 否 | 人均价格，≥ 0，最多两位小数；不填按 0 处理 |
| `businessHours` | string | 否 | 营业时间，≤ 100 字符 |
| `description` | string | 否 | 简介，≤ 500 字符 |
| `imageUrl` | string | 否 | 封面图片地址，须以 `https://`、`http://` 或 `/uploads/` 开头，≤ 500 字符 |

- 防刷：同一登录用户 10 分钟内最多提交 5 次，超出返回 `429 {"code":429,"message":"提交过于频繁，请稍后再试","data":null}`；每次成功提交写服务端日志（店铺 ID、名称、脱敏用户 ID、IP、状态）。
- 传入 `status` / `rating` / `source` / `submittedBy` / `reviewNote` 等未声明字段 → `400`（全局 `ValidationPipe` 开启 `forbidNonWhitelisted`），用户无法自行绕过审核上架。
- 成功响应（HTTP 201）：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "id": 45,
    "name": "一食堂黄焖鸡",
    "status": "pending",
    "source": "user",
    "createdAt": "2026-12-28T00:57:56.546Z",
    "message": "提交成功，等待审核"
  }
}
```

### GET `/api/shops/my-submissions`（我的提交记录，需登录）

需携带 Supabase access token；按当前登录用户返回本人提交的店铺（按提交时间倒序，支持 `page` / `pageSize`，最大 50），未登录 401。响应 `list` 中每项包含：

`id / name / category / location / price / businessHours / description / imageUrl / status / reviewNote / reviewedAt / reviews[] / createdAt / updatedAt`

- `status`：`pending` 待审核、`published` 已通过、`rejected` 已驳回、`offline` 已下架
- `reviewNote`：**仅 `rejected` 时**返回最新驳回原因，其余状态返回空字符串
- `reviews[]`：来自 `shop_reviews` 表的审核记录，每项为 `{ id, status: 'approved' | 'rejected', reason, createdAt }`（最新在前）
- 用户只能看到自己的提交，响应不返回其他用户信息与审核人内部字段

### POST `/api/upload/public`（用户端上传图片）

无需登录，供「上传店铺」页面上传封面；参数、限制与 `POST /api/upload` 完全一致（`multipart/form-data`、字段名 `file`、jpg/jpeg/png/webp、单张 ≤ 5MB）。同一 IP 10 分钟内最多上传 10 张，超出返回 `429`。

## 三、账号与用户接口（Supabase Auth，方案 A）

> 用户与管理员统一使用 Supabase Auth 邮箱 + 密码；账号与密码由 Supabase Auth 管理，NestJS 仅做代理与 JWT 校验，并把登录会话写入 `profiles` 表。管理员**不开放注册**，角色仅由数据库 `profiles.role` 配置（`user` / `admin` / `super_admin`，默认 `user`）。

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| POST | `/api/auth/register` | 公开 | 邮箱密码注册普通用户；角色固定 `user` |
| POST | `/api/auth/login` | 公开 | 邮箱密码登录（用户与管理员共用），返回 Supabase 会话与 `profiles` 用户 |
| POST | `/api/auth/refresh` | 公开 | 使用 `refreshToken` 刷新会话 |
| POST | `/api/auth/logout` | 登录 | 撤销 Supabase 云端会话 |
| GET | `/api/auth/profile` | 登录 | 当前用户资料（昵称、头像、角色、邮箱） |
| PATCH | `/api/auth/profile` | 登录 | 修改昵称 / 头像（不能修改角色） |
| POST | `/api/auth/change-password` | 登录 | 校验原密码后由 Supabase Auth 更新密码 |
| GET | `/api/favorites` | 登录 | 我的云端收藏：`{ shopIds, list, total }`（`list` 只含仍已上架店铺） |
| PUT | `/api/favorites/sync` | 登录 | 把本地收藏 ID 并入云端（不删除云端已有收藏），返回合并后列表 |
| POST | `/api/favorites` | 登录 | 收藏店铺 `{ shopId }`（仅允许已上架且分类 active，幂等） |
| DELETE | `/api/favorites/:shopId` | 登录 | 取消收藏（幂等） |

### POST `/api/auth/register`

```json
{ "email": "student@campus.edu", "password": "Campus1234", "nickname": "爱吃面的同学" }
```

- `email` 合法邮箱；`password` 8–64 位且同时包含字母与数字；`nickname` 选填 1–20 字符，**未填写时默认使用邮箱前缀（最多 20 字）作为昵称**，注册后可在个人资料中修改。
- 成功（HTTP 200，Supabase 未开启邮箱验证时）：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "requiresEmailConfirmation": false,
    "session": {
      "accessToken": "eyJhbGciOi...",
      "refreshToken": "v1.Mr...",
      "expiresIn": 3600,
      "expiresAt": 1798433812000,
      "tokenType": "bearer"
    },
    "user": {
      "id": "uuid",
      "nickname": "爱吃面的同学",
      "avatarUrl": "",
      "role": "user",
      "email": "student@campus.edu",
      "createdAt": "2026-12-28T04:00:00.000Z",
      "updatedAt": "2026-12-28T04:00:00.000Z"
    }
  }
}
```

- 若 Supabase 项目开启邮箱验证：返回 `{ "requiresEmailConfirmation": true, "email": "...", "message": "注册成功，请前往邮箱完成验证后登录" }`，前端提示前往邮箱验证。
- 错误：邮箱已注册 409「该邮箱已注册，请直接登录」；密码强度不足 400；触发限流 429（10 次/分钟）。

### POST `/api/auth/login`

```json
{ "email": "student@campus.edu", "password": "Campus1234" }
```

- 成功返回结构同注册（`session` + `user`，`user.role` 来自 `profiles`）；`user` 额外包含 `status / accountStatus`（`active / muted / banned`）、`ratingAllowed / canRate`、`mutedUntil`；登录成功更新 `profiles.last_login_at`。
- 失败：`401 {"code":401,"message":"邮箱或密码错误","data":null}`；邮箱未验证 401；账号被封禁（`user_admin_status.status = banned`）返回 `403「账号已被封禁，请联系管理员」`；超过限流返回 429。
- 被禁言（`muted` 且未到期或永久禁言）仍可登录浏览，但发帖 / 评论 / 评分 / 投票 / 发私信返回 `403`。
- 管理员与普通用户使用同一登录接口，管理后台登录后前端与后端两次校验 `role`：`admin / super_admin` 进入管理后台；普通用户登录管理后台会被拒绝并跳转用户端；普通用户访问 `/api/admin/**` 返回 403，未登录返回 401。管理员不开放注册，角色仅由数据库 `profiles.role` 配置。

### POST `/api/auth/refresh`

```json
{ "refreshToken": "v1.Mr..." }
```

成功返回新的 `session` + `user`；`refreshToken` 失效返回 401「登录已过期，请重新登录」。

### POST `/api/auth/logout`

需登录。调用 Supabase Auth 注销当前云端会话（撤销 refresh token），返回 `{ "loggedOut": true }`；客户端同时清理本地会话，但保留本地收藏缓存。

### GET / PATCH `/api/auth/profile`

- GET 返回 `{ id, nickname, avatarUrl, role, email, status, accountStatus, ratingAllowed, canRate, mutedUntil, createdAt, updatedAt }`。
- PATCH 请求体可传 `{ "nickname": "新昵称", "avatarUrl": "https://..." }`（至少一项；昵称 1–20 字符，头像需以 `https://`、`http://` 或 `/uploads/` 开头，≤ 500 字符）；不能提交 `role / status`（DTO 白名单 400，数据库触发器 `trg_profiles_role_guard` 双重保护）。昵称修改后，新发布的帖子 / 评论 / 评分 / 评价使用新昵称。
- 普通用户只能查看与修改自己的资料；`role` 不在可修改字段内（DTO 白名单 + 数据库列权限 + 触发器 + RLS 多重约束）。

### POST `/api/auth/change-password`

```json
{ "oldPassword": "Campus1234", "newPassword": "NewCampus5678" }
```

通过重新校验原密码确认身份，再调用 Supabase Auth 更新密码并注销旧会话；成功后客户端应清理本地会话并重新登录。

### 收藏接口说明

- 所有收藏接口均需登录；普通用户只能读写自己的 `favorites` 记录（后端按当前用户 ID 过滤，数据库 RLS 同步约束）。
- `GET /api/favorites` 响应示例：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "shopIds": [15, 3],
    "list": [{ "id": 15, "name": "已上架店铺", "isFavorite": true, "status": "published" }],
    "total": 2
  }
}
```

- 用户端本地 `campus_food_favorites` 缓存继续保留：登录后拉取云端覆盖本地；首次登录云端为空而本地有收藏时通过 `PUT /api/favorites/sync` 并入云端；离线操作先更新本地并标记 dirty，联网后自动并入云端。
- 收藏不存在的店铺或未上架店铺返回 404「店铺不存在或已下架」。

## 四、管理接口（全部需登录且校验管理员角色）

全局 `JwtAuthGuard` 校验 Supabase access token（缺失/失效/伪造 → 401）；`RolesGuard` 校验当前用户的 `profiles.role` 必须为 `admin` 或 `super_admin`（普通用户 → 403），所有 `/admin/**` 路径默认要求管理员角色，`@Roles(...)` 显式标注在管理控制器上；分类删除等接口仅 `super_admin`。管理后台不开放管理员注册，管理员角色由数据库 `profiles.role` 配置。审核通过 / 驳回会在同一事务内写入 `shop_reviews` 审核记录，管理端店铺响应增加 `submittedBy / submitter / reviewedByName / reviewHistory` 字段。

### 1. 数据概览

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/dashboard` | 店铺总数、已通过、待审核、已驳回、已下架；分类总数；榜单总数与已发布榜单数；评价总数、已隐藏评价数、累计投票数；最近新增 5 条店铺（按创建时间倒序） |

响应 `data`：

```json
{
  "shopTotal": 10,
  "published": 8,
  "pending": 1,
  "rejected": 0,
  "offline": 1,
  "categoryTotal": 8,
  "rankingTotal": 2,
  "publishedRankings": 1,
  "reviewTotal": 5,
  "hiddenReviews": 1,
  "voteTotal": 12,
  "recentShops": [
    { "id": 1, "name": "一食堂黄焖鸡", "status": "published", "price": 12, "rating": 4.5, "categoryName": "快餐", "createdAt": "...", "updatedAt": "..." }
  ]
}
```

### 2. 店铺管理与审核

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/shops` | 列表：`keyword`、`status`（`pending` / `published` / `rejected` / `offline`）、`categoryId`、`sort`、`order`、分页；返回全部状态与审核字段 |
| POST | `/api/admin/shops` | 新增，**固定为 `pending`（待审核）**，不直接公开；请求体携带 `status` 会被 400 拒绝 |
| GET | `/api/admin/shops/:id` | 详情（含 `dishes`、`category`、`reviewNote`、`reviewedAt`、`reviewedBy`、`reviewedByName`） |
| PUT | `/api/admin/shops/:id` | 部分更新（`dishes` 传入则整体替换）；`published` 或 `rejected` 编辑后自动回到 `pending` 并清空审核信息（从公开接口隐藏）；`offline` 保持 `offline` |
| DELETE | `/api/admin/shops/:id` | 删除（级联删除菜品，并同步清理 `ranking_items` 中的榜单条目） |
| PATCH | `/api/admin/shops/:id/approve` | 审核通过：`pending` / `rejected` → `published`，记录 `reviewedAt`、`reviewedBy`，清空 `reviewNote`；公开可见 |
| PATCH | `/api/admin/shops/:id/reject` | 审核驳回：`reviewNote` 必填（1–500 字符）；`pending` / `rejected` → `rejected`，记录原因、`reviewedAt`、`reviewedBy` |
| PATCH | `/api/admin/shops/:id/offline` | 下架：→ `offline`，立即从公开接口隐藏；重复下架幂等；记录 `reviewedAt`、`reviewedBy` |
| PATCH | `/api/admin/shops/:id/resubmit` | 重新提交审核：`rejected` / `offline` → `pending`，清空 `reviewNote`、`reviewedAt`、`reviewedBy`；`pending` 幂等返回 |
| PATCH | `/api/admin/shops/:id/status` | 兼容旧版：`published` ≡ `/approve`、`offline` ≡ `/offline`、`pending` ≡ `/resubmit`；驳回请使用 `/reject` |

#### 来源字段与筛选

- `shops.source`：`admin`（管理后台新增，默认）/ `user`（用户端上传店铺）。
- 管理端列表 `GET /api/admin/shops` 支持 `source=admin|user` 筛选；`status=pending` 时**用户端提交的店铺优先展示**。
- 管理端店铺对象新增 `source` 与 `submitterDeviceId`（脱敏为「首 4 位 + `****` + 末 4 位」）；公开接口不返回这两个字段。

#### 审核流转规则

| 操作 | 允许的当前状态 | 结果 | 不允许时的错误（400，`message`） |
|---|---|---|---|
| `approve` | `pending` / `rejected` | `published` | `published`：`该店铺已通过审核，无需重复操作`；`offline`：`已下架店铺需先重新提交审核，再审核通过` |
| `reject` | `pending` / `rejected` | `rejected` | 原因空/空白/超长：`请填写驳回原因（1–500 个字符）`；`published`：`已上架店铺请先下架，再执行驳回`；`offline`：`已下架店铺不能驳回，需先重新提交审核` |
| `offline` | 任意 | `offline` | —（已 `offline` 幂等） |
| `resubmit` | `rejected` / `offline` | `pending` | `published`：`已上架店铺无需重新提交审核`（`pending` 幂等） |
| 编辑（`PUT`） | 任意 | `published` / `rejected` → `pending`；其余状态不变 | — |
| 不存在店铺 | — | — | `404 店铺不存在` |

> 新增或编辑店铺后，必须经管理员审核通过（`published`）才会出现在 `/api/shops`、`/api/shops/:id` 中；已上架店铺编辑保存后也会立即转为 `pending` 并从公开接口隐藏。

#### 新增/更新请求体

```json
{
  "name": "一食堂黄焖鸡",
  "categoryId": 1,
  "location": "一食堂一楼",
  "price": 12,
  "rating": 4.5,
  "businessHours": "10:00-20:00",
  "tags": ["下饭", "鸡肉"],
  "description": "分量比较足",
  "imageUrl": "/uploads/xxx.jpg",
  "dishes": [
    { "name": "黄焖鸡", "price": 12, "description": "招牌", "sort": 0 }
  ]
}
```

字段校验：

| 字段 | 规则 |
|---|---|
| `name` | 必填，1–100 字符（首尾空白去除） |
| `categoryId` | 必填，整数，且分类存在（不存在 400 `分类不存在`） |
| `location` | 可选，≤200 字符 |
| `price` | 可选，数字，≥0，≤999999.99，最多两位小数 |
| `rating` | 可选，数字，0–5，最多一位小数 |
| `businessHours` | 可选，≤100 字符 |
| `tags` | 可选，字符串数组，每项 ≤20 字符，最多 20 个 |
| `description` | 可选，字符串，≤2000 字符 |
| `imageUrl` | 可选，≤500 字符 |
| `status` | **不再接受**：新增固定 `pending`，审核状态只能通过审核接口变更；请求体出现 `status` 返回 400 |
| `dishes[]` | 可选；`name` 必填 ≤100；`price` ≥0；`description` ≤500；`sort` 整数；最多 100 个 |

#### 驳回请求体 `PATCH /api/admin/shops/:id/reject`

```json
{ "reviewNote": "店铺图片与描述不符，请补充真实门头照片后重新提交" }
```

- `reviewNote`：必填字符串，去除首尾空白后 1–500 字符；为空/纯空白/超长 → 400 `请填写驳回原因（1–500 个字符）`。

#### 管理端店铺响应示例（含审核字段）

```json
{
  "id": 9,
  "name": "待审核店铺",
  "categoryId": 1,
  "category": { "id": 1, "name": "快餐", "icon": "🍚" },
  "location": "二食堂二楼",
  "price": 15,
  "rating": 4.2,
  "businessHours": "10:00-21:00",
  "tags": ["新店"],
  "description": "测试店铺",
  "imageUrl": "",
  "status": "rejected",
  "reviewNote": "请补充真实门头照片",
  "reviewedAt": "2026-12-28T01:00:00.000Z",
  "reviewedBy": 1,
  "reviewedByName": "admin",
  "dishes": [],
  "createdAt": "2026-12-28T00:30:00.000Z",
  "updatedAt": "2026-12-28T01:00:00.000Z"
}
```

### 3. 榜单管理

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/rankings` | 榜单列表（全部状态）：`status` 筛选、`keyword` 搜索标题/简介、`page` / `pageSize`；按 `sort` 降序、`createdAt` 降序、`id` 降序；`itemCount` 为榜单内全部条目数 |
| POST | `/api/admin/rankings` | 新建：`title` 必填，`description` / `coverImage` / `sort` 可选（默认 `0`），`status` 默认 `draft`；直接传 `published` 返回 400 |
| GET | `/api/admin/rankings/:id` | 详情：榜单信息 + 全部店铺条目（含非 `published` 店铺及其状态），条目按 `sort` 升序、`id` 升序；不存在 404 |
| PUT | `/api/admin/rankings/:id` | 编辑：`title` / `description` / `coverImage` / `sort` / `status` 任意子集；若结果状态为 `published` 会执行发布校验 |
| PATCH | `/api/admin/rankings/:id/status` | 状态：`{ "status": "draft" \| "published" \| "offline" }`；发布时执行发布校验 |
| DELETE | `/api/admin/rankings/:id` | 删除榜单，并在同一事务内删除全部 `ranking_items`；返回 `{ "deleted": true }` |
| POST | `/api/admin/rankings/:id/items` | 添加店铺：`shopId` 必填，`reason` / `sort` 可选；店铺不存在 404，未通过审核 400，重复添加 400 |
| PUT | `/api/admin/rankings/:id/items/:itemId` | 修改条目：`reason` / `sort` 任意子集；条目不属于该榜单 404 |
| DELETE | `/api/admin/rankings/:id/items/:itemId` | 移除榜单店铺条目；返回 `{ "deleted": true }`；不存在 404 |
| PATCH | `/api/admin/rankings/:id/items/sort` | 批量调整顺序：`items:[{id,sort}]`、`itemIds:[...]`、`orderedIds:[...]` 三选一；后两者按数组顺序赋 `sort=1..n`；返回榜单详情 |

#### 字段校验

| 字段 | 规则 |
|---|---|
| `title` | 新建必填；1–100 字符（首尾空白去除） |
| `description` | 可选，≤2000 字符 |
| `coverImage` | 可选，≤500 字符（一般为 `/api/upload` 返回的 URL） |
| `sort` | 可选，整数 0–9999，默认 0；越大越靠前 |
| `status` | 可选，`draft` / `published` / `offline`，默认 `draft`；非法值 400 `status 仅支持 draft / published / offline` |
| `items[].shopId` | 必填，整数 ≥1 |
| `items[].reason` | 可选，≤500 字符（首尾空白去除） |
| `items[].sort` | 可选，整数 0–9999，默认 0；升序展示，数字越小越靠前 |

#### 发布校验（`PATCH /:id/status` 设为 `published`、`PUT /:id` 结果状态为 `published` 时执行）

按顺序检查，任一不通过返回 400：

1. 标题非空 → `榜单标题不能为空，无法发布`
2. 至少一个店铺条目 → `榜单至少需要添加一个店铺后才能发布`
3. 所有条目店铺均为 `published` → `榜单包含未通过审核或已下架的店铺（店铺名A、店铺名B），请先移除或重新审核后再发布`

> 发布后若榜单内某店铺被编辑（回到 `pending`）、驳回或下架，公开详情与公开列表的 `itemCount` 会自动排除该店铺（不会显示未上架店铺）；如需替换或移除，在管理端调整条目后重新发布即可。

#### 新建榜单请求体 `POST /api/admin/rankings`

```json
{
  "title": "本周校园人气榜",
  "description": "本周同学们最常点的 5 家窗口",
  "coverImage": "/uploads/202612/xxxx.jpg",
  "sort": 100,
  "status": "draft"
}
```

成功返回管理端榜单详情（含空 `items: []`）。直接传 `"status": "published"` → `400 新建榜单请先保存为草稿并添加店铺后再发布`。

#### 管理端榜单详情响应示例

```json
{
  "id": 1,
  "title": "本周校园人气榜",
  "coverImage": "",
  "description": "本周同学们最常点的 5 家窗口",
  "status": "draft",
  "sort": 100,
  "itemCount": 2,
  "createdAt": "2026-12-28T00:00:00.000Z",
  "updatedAt": "2026-12-28T00:00:00.000Z",
  "items": [
    {
      "id": 10,
      "rankingId": 1,
      "shopId": 1,
      "reason": "分量足、出餐快，学生党首选",
      "sort": 1,
      "createdAt": "2026-12-28T00:00:00.000Z",
      "updatedAt": "2026-12-28T00:00:00.000Z",
      "shop": {
        "id": 1,
        "name": "一食堂黄焖鸡",
        "categoryId": 1,
        "category": { "id": 1, "name": "快餐", "icon": "🍚" },
        "location": "一食堂一楼",
        "price": 12,
        "rating": 4.5,
        "businessHours": "10:00-20:00",
        "tags": ["下饭", "鸡肉"],
        "description": "分量比较足",
        "imageUrl": "",
        "status": "published",
        "createdAt": "2026-12-28T00:00:00.000Z",
        "updatedAt": "2026-12-28T00:00:00.000Z"
      }
    }
  ]
}
```

#### 添加店铺请求体 `POST /api/admin/rankings/:id/items`

```json
{ "shopId": 1, "reason": "分量足、出餐快，学生党首选", "sort": 0 }
```

错误：

| 场景 | 状态码 | `message` |
|---|---|---|
| 榜单不存在 | 404 | `榜单不存在` |
| `shopId` 缺失/非法 | 400 | 参数校验信息（如 `shopId 必须为整数`） |
| 店铺不存在 | 404 | `店铺不存在` |
| 店铺非 `published`（pending / rejected / offline） | 400 | `仅已通过审核（published）的店铺可以加入榜单` |
| 同一榜单重复添加同一店铺 | 400 | `该店铺已在榜单中，不能重复添加` |
| `reason` 超过 500 字符 | 400 | `推荐理由最多 500 个字符` |

#### 修改条目 `PUT /api/admin/rankings/:id/items/:itemId`

```json
{ "reason": "汤头清爽，可免费加面", "sort": 2 }
```

- 两个字段均可选，仅更新传入字段；返回更新后的条目（含 `shop`）；条目不存在或不属于该榜单 → 404 `榜单条目不存在`。

#### 批量调整顺序 `PATCH /api/admin/rankings/:id/items/sort`

三种写法任选其一：

```json
{ "items": [{ "id": 10, "sort": 1 }, { "id": 11, "sort": 2 }] }
```

```json
{ "itemIds": [11, 10] }
```

```json
{ "orderedIds": [11, 10] }
```

- `itemIds` / `orderedIds` 按数组顺序赋 `sort = 1..n`；`items` 按给定 `sort` 更新。
- 错误：榜单无任何条目 → 400 `榜单暂无店铺条目，无法调整顺序`；条目不属于该榜单 → 400 `条目 X 不属于该榜单`；未提供任何列表 → 400 `请提供 items、itemIds 或 orderedIds`；顺序列表重复 → 400 `排序列表中存在重复条目`。
- 成功返回更新后的管理端榜单详情。

#### 榜单状态与删除

- `PATCH /api/admin/rankings/:id/status` 示例：`{ "status": "published" }`；发布校验失败返回 400 与上述原因；下线传 `offline`，下线后公开列表与详情立即不可见（404）。
- `DELETE /api/admin/rankings/:id`：返回 `{ "code": 0, "message": "ok", "data": { "deleted": true } }`；榜单不存在 404 `榜单不存在`。
- 删除店铺（`DELETE /api/admin/shops/:id`）会同步删除该店铺在所有榜单中的条目，榜单 `itemCount` 随之减少。

### 4. 评价与投票管理

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/reviews` | 评价列表（需 JWT）：支持 `status`（`published` / `hidden`）、`shopId`、`rating`（1–5）、`keyword`（评价内容 / 昵称 / 店铺名 / 回复）、`page` / `pageSize`；按提交时间倒序；返回所属店铺与脱敏设备标识 |
| PATCH | `/api/admin/reviews/:id/status` | 隐藏 / 恢复评价：`{ "status": "hidden" \| "published" }`；非法状态 400，评价不存在 404；隐藏后该评价不再出现在公开列表与公开均分统计中 |
| PUT | `/api/admin/reviews/:id/reply` | 回复评价：`{ "reply": "感谢支持，欢迎常来！" }`；去除首尾空白后 0–300 字；非空保存并记录 `repliedAt`，空字符串 / 空白 / 省略 `reply` 表示清除回复并置 `repliedAt=null` |
| DELETE | `/api/admin/reviews/:id` | 删除评价（不可恢复）；不存在 404；返回 `{ "deleted": true }` |
| GET | `/api/admin/votes/stats` | 店铺投票统计（需 JWT）：`keyword` 可选（按店铺名称筛选）；返回全部店铺的累计票数与今日票数（按 `totalVotes` 降序、`todayVotes` 降序、`shopId` 升序），以及全站累计票数、今日票数、店铺数与有票店铺数 |

#### 管理端评价响应示例

```json
{
  "id": 12,
  "shopId": 1,
  "shop": { "id": 1, "name": "一食堂黄焖鸡", "status": "published", "categoryName": "快餐" },
  "nickname": "干饭小王",
  "rating": 5,
  "content": "分量很足，出餐也快，下次还会来。",
  "reply": "感谢支持，欢迎常来！",
  "repliedAt": "2026-12-28T02:00:00.000Z",
  "status": "published",
  "deviceId": "d_lz****9q0",
  "createdAt": "2026-12-28T01:30:00.000Z",
  "updatedAt": "2026-12-28T01:30:00.000Z"
}
```

> `deviceId` 在管理端仅返回脱敏形式（首 4 位 + `****` + 末 4 位），任何接口均不返回原始设备标识与敏感信息；`keyword` 搜索支持评价内容、昵称、店铺名与管理员回复。

#### 投票统计响应示例

```json
{
  "list": [
    {
      "rank": 1,
      "shopId": 1,
      "shopName": "一食堂黄焖鸡",
      "categoryName": "快餐",
      "shopStatus": "published",
      "totalVotes": 3,
      "todayVotes": 2
    }
  ],
  "totalVotes": 3,
  "todayVotes": 2,
  "shopCount": 10,
  "votedShops": 1,
  "today": "2026-12-28"
}
```

- `keyword` 只过滤 `list` 中的店铺，不影响 `totalVotes` / `todayVotes` / `shopCount` / `votedShops` 全站汇总；`today` 为统计自然日（Asia/Shanghai）。

### 5. 分类管理

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/categories` | 全部分类（含 `inactive`），按 `sort` 升序，并返回各分类下店铺数 `shopCount` |
| POST | `/api/admin/categories` | 新增：`{ name, icon?, sort?, status? }` |
| PUT | `/api/admin/categories/:id` | 更新：`name/icon/sort/status` 任意子集 |
| DELETE | `/api/admin/categories/:id` | 删除；分类下存在店铺时 `409`；需 `super_admin` |

### 6. 图片上传

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| POST | `/api/upload` | JWT | `multipart/form-data`，字段名 `file`，单文件最大 5MB（管理后台店铺封面与**榜单封面**共用） |
| POST | `/api/upload/public` | 公开 | 同上，供用户端「上传店铺」上传封面；同一 IP 10 分钟最多 10 张，超出 `429` |

- 允许 MIME：`image/jpeg`、`image/png`、`image/webp`（同时校验扩展名 `.jpg/.jpeg/.png/.webp` 与文件头魔数）
- 存储：`server/uploads/YYYYMM/<uuid>_v1.<ext>`（原图，最大宽 1200px）与 `server/uploads/YYYYMM/<uuid>_v1_thumb.<ext>`（缩略图，宽 400px）；`UPLOAD_DIR` 可改，不使用用户原始文件名；静态访问 `/uploads/...`，`Cache-Control: max-age=2592000, immutable`（30 天，文件名带版本号）
- 处理：服务端用 sharp 按 EXIF 方向旋转并压缩；JPEG 原图质量 82 / 缩略图 78（progressive + mozjpeg），WebP 80 / 78，PNG `compressionLevel=9`；解码像素上限 4000 万
- 响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "url": "https://api.example.com/uploads/202612/<uuid>_v1.jpg",
    "thumbUrl": "https://api.example.com/uploads/202612/<uuid>_v1_thumb.jpg",
    "filename": "202612/<uuid>_v1.jpg",
    "thumbFilename": "202612/<uuid>_v1_thumb.jpg",
    "width": 1200,
    "height": 900,
    "size": 102400,
    "thumbSize": 18200,
    "mime": "image/jpeg",
    "maxSize": 5242880
  }
}
```

- 列表使用 `thumbUrl`，详情页使用 `url`；旧图片（无 `_v1` 版本号）没有缩略图，前端按文件名规则取不到时自动回退原图
- 非法类型 → `400 {"code":400,"message":"仅支持 jpg/jpeg/png/webp 图片","data":null}`；字段名不是 `file` → `400 {"code":400,"message":"上传字段名应为 file 且仅支持单张图片","data":null}`；超过上限 → `413 {"code":413,"message":"图片大小不能超过 5MB","data":null}`（默认 5MB）；图片内容无法解码 → `400 {"code":400,"message":"图片内容无法解析，请更换图片后重试","data":null}`。
- `MAX_FILE_SIZE` 默认 `5242880`，超过 5MB 的配置仍按 5MB 执行；生产环境必须配置 HTTPS 的 `PUBLIC_BASE_URL` 或使用 Render 自动注入的 `RENDER_EXTERNAL_URL`（Railway 需显式配置 `PUBLIC_BASE_URL`），且不能为 `localhost` / `127.0.0.1`，否则上传接口返回 500 配置错误。

### 7. 数据备份与恢复（JSON 导入导出）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/data/export` | 导出全部店铺（含 `category` 名称字符串、`dishes`、`status`、`reviewNote`、`reviewedAt`、`reviewedBy`），字段兼容 v0.1 JSON |
| POST | `/api/admin/data/import` | 导入 JSON 数组：`{ "shops": [...], "overwrite": true }`；按 `id` 更新，无 `id` 新增，`category` 按名称匹配或自动创建；`status` 仅接受 `pending/published/rejected/offline`，缺省为 `pending`；返回 `{ created, updated, skipped }` |

> 导出/导入只覆盖店铺（含菜品）与分类，不包含榜单、评价与投票；榜单在「榜单管理」中维护，评价与投票在「评价与投票」中管理。删除店铺会级联删除其菜品、榜单条目、评价与投票记录。

### 8. Swagger 与 CORS

- `/api/docs`：Swagger UI（Bearer 认证已配置，可右上角 Authorize 填 Token 直接调试管理接口）；旧 `/docs` 302 跳转
- `/api/docs-json`：OpenAPI 3 JSON（`version: 0.8.0`）
- 开关：`SWAGGER_ENABLED=true|false`；未设置时非生产开启、生产关闭（生产未显式开启时 `/api/docs` 返回 404）
- 生产环境（`NODE_ENV=production`）CORS 仅放行 `CORS_ORIGIN` 白名单中的域名（兼容旧 `CORS_ORIGINS`，`CORS_ORIGIN` 优先），忽略 `*`，不放行 `localhost` / `127.0.0.1`
- Swagger 标签分组：`公开接口`、`auth`、`店铺管理`、`榜单管理`、`评价与投票管理`、`admin-categories`、`upload`、`admin-dashboard`、`admin-data`

## 五、社区、投票与举报接口（v0.7.0）

所有接口返回统一响应 `{ "code": 0, "message": "ok", "data": ... }`；公开接口携带有效 Token 时会附加个性化字段（如 `likedByMe` / `myOptionId`），游客请求不带 Token 也能访问。

### 帖子

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/posts?page=1&pageSize=10&keyword=&category=&sort=&feed=` | 公开 | 帖子列表，仅 `status=published`；支持 `category=food\|shop\|help`、`sort=latest\|hot\|recommended`、`feed=following`（需登录，未登录 401，仅返回已关注用户的帖子）；置顶帖优先；返回作者、点赞数、评论数、`likedByMe`、`images / category / isPinned / isFeatured`、关联已上架店铺摘要、`hasVote` |
| GET | `/api/posts/mine?page=1&pageSize=10&keyword=` | 登录 | 我的帖子（含管理员下架的 `hidden` 状态），仅返回当前用户发布 |
| GET | `/api/posts/:id` | 公开 | 帖子详情，仅 `published` 可见，其余 404 |
| POST | `/api/posts` | 登录 | 发布帖子，body：`{ title(1–120), content(1–5000), shopId?, category?(food\|shop\|help，默认 food), images?(string[]，最多 9 张公开上传 URL) }`；`user_id / author_id` 取自当前登录用户，`author_name` 由后端读取 `profiles.nickname` 生成，`status` 固定 `published`；`shopId` 只能关联已上架且分类启用的店铺；前端传入 `author_name / authorName` 会被忽略；`userId / authorId` 等未授权字段返回 400；账号无昵称返回 400「请先在个人资料中完善昵称后再发帖」；发布成功后向粉丝写入站内通知（`follow_post`） |
| PATCH | `/api/posts/:id` | 登录（仅作者） | 编辑自己的帖子，body 可含 `title / content / shopId / category / images`；`author_name` 同步刷新为当前资料昵称；非作者返回 403 |
| DELETE | `/api/posts/:id` | 登录（仅作者） | 删除自己的帖子（级联评论 / 点赞 / 投票），返回 `{ id, deleted: true }` |
| POST | `/api/posts/:id/like` | 登录 | 点赞（幂等），返回 `{ postId, liked: true, likeCount }` |
| DELETE | `/api/posts/:id/like` | 登录 | 取消点赞，返回 `{ postId, liked: false, likeCount }` |

### 评论

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/posts/:id/comments?page=1&pageSize=10` | 公开 | 评论列表，仅 `status=published` 且所属帖子为 `published`；按时间正序 |
| POST | `/api/posts/:id/comments` | 登录 | 发布评论，body：`{ content(1–1000), parentId? }`；`user_id / author_id / author_name` 由后端按登录账号与 `profiles.nickname` 写入；忽略前端 `author_name / authorName`；账号无昵称返回 400「请先在个人资料中完善昵称后再评论」；第一版不实现多层评论 |
| DELETE | `/api/comments/:id` | 登录（作者或管理员） | 删除自己的评论；管理员也可调用；非本人返回 403 |

### 投票

> 说明：旧版店铺人气投票表已由 `votes` 重命名为 `shop_votes`（历史数据保留），`votes / vote_options / vote_records` 用于帖子投票。

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/votes?page=1&pageSize=10&postId=` | 公开 | 投票列表（仅 `published`），含选项、票数、百分比、总票数、`hasVoted / myOptionId` |
| GET | `/api/votes/:id` | 公开 | 投票详情与结果；未登录时 `myOptionId=null`、`hasVoted=false` |
| POST | `/api/votes` | 登录 | 创建投票（扩展接口，支持发帖时创建），body：`{ title(1–200), options: string[] 或 {text}[]（2–10 个）, postId? }`；关联帖子时必须为自己的已发布帖子 |
| POST | `/api/votes/:id/options/:optionId` | 登录 | 投票；`vote_records(user_id, vote_id)` 唯一约束 + 后端校验，同一用户同一投票只能投一次，重复返回 400；返回最新投票结果 |

### 举报

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | `/api/reports` | 登录 | 举报帖子、评论或私信，body：`{ targetType: 'post' | 'comment' | 'message', targetId, reason(1–500) }`；举报私信时当前用户必须是该消息所在会话参与者（否则 404）；默认 `status=pending`，由管理员处理 |

### 社区管理接口（全部需管理员角色 `admin / super_admin`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/posts?status=&keyword=&id=&page=&pageSize=` | 帖子管理列表（含 `published / hidden`、作者、互动数、待处理举报数） |
| DELETE | `/api/admin/posts/:id` | 删除 / 下架违规帖子（置 `hidden`，同步下架其投票并处理相关待处理举报） |
| PATCH | `/api/admin/posts/:id/restore` | 恢复已下架帖子 |
| GET | `/api/admin/comments?postId=&status=&keyword=&page=&pageSize=` | 评论管理列表（含所属帖子、作者、待处理举报数） |
| DELETE | `/api/admin/comments/:id` | 隐藏违规评论并处理相关待处理举报 |
| GET | `/api/admin/reports?status=&targetType=&page=&pageSize=` | 举报列表：举报原因、举报人、被举报内容摘要与处理状态 |
| PATCH | `/api/admin/reports/:id` | 处理举报，body：`{ status: 'resolved' | 'rejected' }`，记录处理人与处理时间 |
| PATCH | `/api/admin/posts/:id/pin` | 帖子置顶 / 取消置顶（v0.8.0），body：`{ pinned: boolean }` |
| PATCH | `/api/admin/posts/:id/feature` | 帖子加精 / 取消加精（v0.8.0），body：`{ featured: boolean }` |

### 作者昵称规则（v0.7.0）

- 帖子与评论响应包含 `authorId`、`authorName`、保留兼容字段 `userId`，以及 `author: { id, nickname, avatarUrl }`；`authorName` / `author.nickname` 来自当前账号 `profiles.nickname`（`author_name` 为后端生成冗余快照，显示优先取账号资料当前昵称）。
- 前端发帖 / 评论不得传入昵称作为作者名；即使传入 `author_name / authorName` 也会被忽略；传入 `authorId / userId` 等作者字段会被 `ValidationPipe` 白名单拒绝（400）。
- 普通用户只能编辑 / 删除自己的帖子与评论；管理员可删除违规内容（帖子 / 评论置 `hidden`，管理端保留记录）。

### 社区响应示例

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "id": 1,
    "userId": "uuid",
    "authorId": "uuid",
    "authorName": "同学一",
    "title": "二食堂新窗口测评",
    "content": "分量很足，微辣刚刚好。",
    "shopId": 1,
    "status": "published",
    "author": { "id": "uuid", "nickname": "同学一", "avatarUrl": "" },
    "likeCount": 1,
    "commentCount": 2,
    "likedByMe": true,
    "shop": { "id": 1, "name": "示例店铺" },
    "hasVote": true,
    "createdAt": "2026-12-28T12:00:00.000Z",
    "updatedAt": "2026-12-28T12:00:00.000Z"
  }
}
```

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "id": 1,
    "postId": 1,
    "title": "这周去二食堂吃哪家？",
    "totalVotes": 2,
    "hasVoted": true,
    "myOptionId": 2,
    "options": [
      { "id": 1, "text": "麻辣香锅", "count": 1, "percentage": 50 },
      { "id": 2, "text": "黄焖鸡", "count": 1, "percentage": 50 }
    ]
  }
}
```

## 六、用户端访问策略（App / H5）

1. 用户端为**原生 UniApp 页面**，不使用 `<web-view>`、不加载任何本地 `index.html`；所有数据通过 `uni.request` 请求 NestJS API。v0.7.0 起 `pages.json` 首个页面为登录页 `pages/login/index`（提供登录 / 注册 / 游客登录，已登录用户自动进入首页），登录后进入首页 `pages/index/index`；v0.3.0 新增榜单列表 `pages/rankings/index` 与榜单详情 `pages/rankings/detail`；v0.4.0 在店铺详情页 `pages/detail/detail` 新增人气投票与同学评价模块；v0.7.0 新增社区 `pages/community/*`（发帖页只读展示当前账号昵称、不提供昵称输入框）与投票 `pages/votes/*`。
2. `baseUrl` 优先级：设置页保存的接口地址 > 环境变量 `VITE_API_BASE_URL` > 未配置（不硬编码 `localhost`/`127.0.0.1`，直接回退缓存 / 示例数据）。
   - 开发环境：`app/.env.development`（由 `.env.development.example` 复制，不入库）或 `.env.local` 填写电脑局域网 IP，如 `http://192.168.1.100:3000/api`；
   - 正式环境：`app/.env.production` 或 Cloudflare Pages 环境变量填写线上后端的 HTTPS 地址（当前为 `https://campus-food-map-api-production.up.railway.app/api`）；生产构建会校验 HTTPS 且拒绝 `localhost` / `127.0.0.1`；
   - 只填协议 + 主机 + 端口时自动补 `/api`；未配置时请求立即失败并走离线回退。
3. 启动时 `GET /api/shops?pageSize=100&sort=default&order=desc`（服务端单页上限 100，超过 100 家时按 `page` 自动翻页取全量），同时请求 `GET /api/categories` 缓存分类名（`campus_food_categories`）：
   - 成功：写入本地缓存（`campus_food_shops`）与元信息 `campus_food_meta`（`source='api'`、`syncedAt`、`apiBase`）；
   - 失败（网络异常 / 超时 / 5xx / 未配置地址）：读取本地缓存并显示「离线缓存 · 最后同步 …」；无缓存时回退内置示例数据（`source='sample'`，来自 `app/src/data/sample-shops.json`）。
   - 自动同步最短间隔 60 秒；首页「刷新数据」、下拉刷新、设置页「刷新线上数据」会强制同步。
4. 详情页按 `id` 请求 `GET /api/shops/:id`，成功后回写缓存；失败（离线 / 超时 / 404）回退缓存。
5. 收藏本地缓存 `campus_food_favorites`（店铺 id 列表）保留；**v0.7.0 起收藏与查看我的收藏均需登录**：未登录点击收藏按钮记录当前页面并跳转登录页，登录成功后返回原页面并继续执行收藏操作；登录后自动通过 `/api/favorites` 与云端同步，离线仍读取本地缓存，离线操作标记 `campus_food_favorites_dirty` 并在联网后合并；店铺数据经 `campus_food_shops` 注入 `isFavorite`；随机推荐仅从当前筛选结果中抽取。
6. 设置页提供：刷新线上数据、设置接口地址、导出本地收藏 JSON（`campus-food-favorites-YYYYMMDD.json`）、导入 JSON（文件 / 粘贴 / 剪贴板）、清除店铺缓存（保留收藏）、查看版本。
7. JSON 导入合并到本地缓存并标记 `source='import'`；60 秒内首页不自动覆盖，手动刷新或超过 60 秒后的同步以线上 `published` 数据为准。

### 榜单数据访问策略（v0.3.0，v0.7.0 调整）

1. **v0.7.0 起首页不再展示「校园榜单 / 最新榜单」横向栏**，首页仅保留店铺搜索、分类筛选、店铺列表、今天吃什么、上传店铺；榜单统一在「全部榜单」页 `pages/rankings/index` 展示。
2. 榜单列表页 `pages/rankings/index` 分页下拉刷新 / 上拉加载（`page` + `pageSize=10`），展示全部已发布榜单；顶部提供「全部榜单 / 最新榜单」两个切换项，最新榜单作为其中一项（`sortBy=latest`）展示；仅展示接口返回的 `published` 榜单；接口失败读取 `campus_food_rankings` 缓存并提示，无缓存时显示空态（不整页空白）。
3. 榜单详情页 `pages/rankings/detail?id=<id>`：请求 `GET /api/rankings/:id`；成功写入 `campus_food_ranking_detail_<id>` 缓存（含 `syncedAt`），仅保留 `shop.status==='published'` 的条目并按 `sort` 升序展示；失败或离线读取对应缓存并标记「离线缓存」，无缓存或榜单不存在/已下线时显示空态「重新加载」。
4. 榜单内店铺卡片展示名称、分类、位置、价格、评分与推荐理由；点击进入店铺详情 `pages/detail/detail?id=<shopId>`；店铺详情仍只展示 `published` 店铺，收藏能力不受影响。
5. 缓存清理：设置页「清除店铺缓存」仅清除店铺相关缓存（`campus_food_shops` / `campus_food_meta` / `campus_food_categories`），保留收藏与榜单缓存；榜单缓存随成功同步自动刷新；v0.7.0 社区帖子列表缓存 `campus_food_posts_cache_<keyword>` 在离线时回退读取。

### 评价与投票数据访问策略（v0.4.0 / v0.7.0 权限调整）

1. 设备标识：客户端首次使用生成匿名 `deviceId`（格式 `d_<时间戳36进制><随机串>`，满足 `^[A-Za-z0-9_-]{8,63}$`），保存在本地 `campus_food_device_id`；用于服务端限制「同一设备同店每天 1 条评价、1 票」；v0.7.0 起提交店铺评价与店铺人气投票均需登录，公开读取评价列表仍允许游客访问。昵称仅本机保存（`campus_food_nickname`），提交评价时作为默认值。
2. 店铺详情页 `pages/detail/detail?id=<id>` 请求 `GET /api/shops/:id?deviceId=<deviceId>`，同时获取 `voteCount`、`todayVoteCount`、`reviewCount`、`reviewAvg` 与 `hasVotedToday`；断网时回退 `campus_food_shops` 缓存中的票数并展示。
3. 人气投票：点击按钮调用 `POST /api/shops/:id/vote`，已投时调用 `DELETE /api/shops/:id/vote?deviceId=...`；成功后用返回的 `voteCount`、`todayVoteCount`、`hasVotedToday` 更新界面与店铺缓存，并在本地记录当日已投状态（`campus_food_my_votes`，按本地自然日隔离）；失败时展示服务端中文提示，若提示当日已投则自动刷新详情以服务端状态为准。
4. 评价列表：进入详情页请求 `GET /api/shops/:id/reviews?page=1&pageSize=5`；成功写入 `campus_food_reviews_<shopId>` 缓存（含 `list`、`total`、`averageRating`、`syncedAt`）；支持「加载更多评价」分页；失败时读取缓存并提示「评价加载失败，已显示缓存」，无缓存时评价区显示失败提示与「重新加载」按钮（不影响店铺详情主体），不整页空白。
5. 提交评价：前端校验评分 1–5、内容非空且不超过 300 字、昵称不超过 20 字；成功后清空内容并重新拉取第一页，更新平均分与总数；同一设备同店当日重复提交时展示服务端提示「今天已经评价过这家店铺了，明天再来吧」。
6. 公开接口只返回展示中的评价与已上架店铺的数据；管理员在后台隐藏、回复或删除评价后，用户端下一次加载即同步更新。店铺被下架或重新进入审核时，其公开评价与投票接口返回 404。

### 账号、提交与收藏数据访问策略（v0.6.0）

1. 账号页：`pages/login/index`（邮箱 + 密码登录，支持 `redirect` 回跳）、`pages/register/index`（昵称选填、邮箱、密码 8–64 位含字母与数字、确认密码）、`pages/profile/index`（个人资料、修改昵称、我的提交 / 我的收藏 / 上传店铺 / 退出登录）、`pages/my-submissions/index`（按账号展示提交与审核记录）。设置页顶部新增账号区块，「我的」入口加入 `cf-nav`。
2. 会话管理：`utils/session.js` 使用 `campus_food_auth_session` 保存 `accessToken / refreshToken / expiresAt / user`；`request.js` 自动附带 `Authorization: Bearer <accessToken>`，遇到 401 时用 `refreshToken` 调用 `/api/auth/refresh` 续期并重放请求一次，失败则清理会话；退出登录调用 `/api/auth/logout` 撤销云端会话并清理本地会话与提交缓存，但保留本地收藏缓存。
3. 上传店铺：未登录点击首页「上传店铺」弹出「请先登录」提示并可跳转登录页（带 `redirect=/pages/submit-shop/index`）；提交页未登录时展示登录引导而非表单；登录后提交固定 `pending / source=user / submitted_by=当前用户`，不再传 `deviceId`。
4. 我的提交：登录后请求 `GET /api/shops/my-submissions?page=1&pageSize=20`，仅返回当前账号提交；离线时回退本地 `campus_food_submissions` 缓存；展示 `pending / published / rejected / offline` 状态、驳回原因 `reviewNote` 与 `reviews[]` 审核记录。
5. 收藏同步：登录后进入首页 / 收藏页 / 个人中心 / 启动时调用 `syncFavoritesFromCloud`；云端返回的已上架店铺详情会合并进本地店铺缓存以便离线查看；收藏页显示「已与云端同步 · HH:mm」或「离线模式：正在读取本机收藏缓存」。

### 社区、投票与登录回跳策略（v0.7.0）

1. 启动流程：`pages.json` 第一页为 `pages/login/index`；登录页提供登录、注册、游客登录，已登录用户 `onShow` 直接 `reLaunch` 首页；游客登录后清除登录暂存并进入首页；退出登录（个人中心 / 设置）清理会话后 `reLaunch` 登录页。
2. 登录回跳：`utils/auth-guard.js` 统一处理 `requireLogin`、`getCurrentPageUrl`、`setLoginRedirect`、`setPendingAction`、`consumePendingAction`；未登录点击受限操作时保存当前页面与待续操作（如 `favorite` / `post-like` / `post-comment` / `poll-vote` / `shop-vote` / `shop-review` / `report-post` / `report-comment`），登录成功后 `redirectTo` 原页面并在目标页 `onShow` 消费待续操作；游客可浏览店铺、全部榜单、社区帖子与评论。
3. 游客限制：评论、收藏、投票、发帖、点赞、举报、上传店铺、查看我的收藏、查看我的帖子均必须登录；前端隐藏或跳转登录不能替代后端校验，后端全局 `JwtAuthGuard` 对未标记 `@Public()` 的接口校验 Supabase JWT，管理接口额外经 `RolesGuard` 校验 `admin / super_admin`。
4. 社区页面：`pages/community/index`（帖子列表 / 搜索 / 缓存）、`pages/community/detail`（详情 / 点赞 / 评论 / 内嵌投票 / 举报 / 作者编辑删除）、`pages/community/create`（发帖与编辑，可关联已上架店铺并顺便创建投票）、`pages/community/my-posts`（我的帖子含下架状态）；`pages/votes/index`（投票列表与创建投票）、`pages/votes/detail`（投票详情与实时结果）。
5. 公开内容过滤：公开接口只返回 `posts.status='published'`、`post_comments.status='published'` 且所属帖子正常、`votes.status='published'`；管理员下架帖子会同步隐藏其投票与评论；列表 / 详情 / 投票响应仅返回公开所需的作者昵称、头像与聚合计数，不返回用户邮箱等敏感信息。

## 七、私信、关注、通知与商家认领接口（v0.8.0）

所有接口统一返回 `{ "code": 0, "message": "ok", "data": ... }`；未登录访问必须登录接口返回 `401`，越权访问他人资源返回 `403` / `404`；前端隐藏按钮不替代后端权限校验。

### 1. 私信

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/conversations` | 登录 | 当前用户参与的会话列表：对方用户 `otherUser`（昵称 / 头像）、最后一条消息 `lastMessage`、`lastMessageAt`、未读数 `unreadCount`；不返回他人会话 |
| POST | `/api/conversations` | 登录 | 创建或获取与目标用户的会话，body：`{ userId }`（兼容 `recipientId`）；目标必须是已存在的普通用户或管理员；禁止向自己发送（400）；返回 `{ id, otherUser, ... }` |
| GET | `/api/conversations/:id/messages` | 登录（仅参与者） | 会话历史消息（分页，`page / pageSize`；返回按时间正序的 `list` 与 `total`）；非参与者 404 / 403 |
| POST | `/api/conversations/:id/messages` | 登录（仅参与者） | 发送文本消息，body：`{ content(1–2000) }`；`sender_id` 由后端按当前登录用户生成，前端传入 `sender_id / senderId` 会被忽略；仅支持文本，不支持语音 / 视频 / 文件；返回发送后的单条消息 |
| PATCH | `/api/messages/:id/read` | 登录（仅接收方 / 会话参与者） | 标记单条消息已读；返回消息与更新结果 |

- 会话最多包含两个参与者（`(conversation_id, user_id)` 主键唯一 + 触发器限制最多 2 人）；`messages.sender_id` 关联 `profiles` 与 `auth.users`。
- 普通用户不能查看他人私信；管理员仅在举报处理接口 `GET /api/admin/reports` 中可见被举报私信内容，管理后台不提供普通用户私信浏览；违规私信通过 `POST /api/reports`（`targetType=message`）处理。
- 权限（RLS）：`conversations / conversation_participants / messages` 对 `anon` 无权限；`authenticated` 仅可读取自己参与的会话 / 参与者 / 消息，只能以 `sender_id = auth.uid()` 插入消息，且仅可更新 `messages.is_read` 与 `conversation_participants.last_read_at`（不可改消息正文）。

### 2. 关注与个人主页

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/users/:id` | 公开 | 公开个人主页：`id / nickname / avatarUrl / followersCount / followingCount / postCount / isFollowing / isSelf / createdAt`（不返回邮箱等敏感信息） |
| GET | `/api/users/:id/posts` | 公开 | 用户发布的公开帖子（分页，仅 `published`；支持 `category / sort`） |
| GET | `/api/users/:id/following` | 公开 | 关注列表（分页：用户摘要 + 关注时间 + `isFollowing`） |
| GET | `/api/users/:id/followers` | 公开 | 粉丝列表（分页） |
| POST | `/api/users/:id/follow` | 登录 | 关注用户；不能关注自己（400）；重复关注幂等；目标必须存在（404）；返回 `{ following: true, followersCount, followingCount }` |
| DELETE | `/api/users/:id/follow` | 登录 | 取消关注；幂等；返回 `{ following: false, ... }` |

- `user_follows` 唯一约束 `(follower_id, following_id)`、`CHECK (follower_id <> following_id)`；`follower_id` 由后端按当前登录用户生成；第一版不做关注审核。
- 新帖发布后向粉丝写入站内通知（`type=follow_post`）。

### 3. 站内通知

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/notifications?page=&pageSize=&unreadOnly=` | 登录 | 仅返回自己的通知列表与未读总数 `unreadCount` |
| PATCH | `/api/notifications/read-all` | 登录 | 将当前用户全部通知标记已读，返回 `{ updated }` |
| PATCH | `/api/notifications/:id/read` | 登录 | 标记自己的单条通知已读；他人通知 404 |

### 4. 商家认领

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | `/api/shop-claims` | 登录 | 提交认领申请，body：`{ shopId, contact(1–100), reason(1–1000) }`；`applicant_id` 由后端按登录用户生成，前端传入 `user_id / applicant_id / userId / applicantId` 一律忽略；店铺必须存在且为 `published`；店铺已有 `approved` 认领或本人已有有效（`pending / approved`）申请返回 `409`；提交后状态固定 `pending`；不覆盖店铺原有数据 |
| GET | `/api/shop-claims/mine` | 登录 | 我的认领申请列表（仅本人，含店铺摘要、状态、审核原因 `reviewNote`、审核时间与是否已认证） |
| PATCH | `/api/shops/:id` | 登录（已认证商家） | 商家维护已认领店铺基础信息，body 可含 `name / location / price / rating / businessHours / tags / description / imageUrl / dishes`；**不可修改公开状态 `status` 与 `categoryId`**（传 `status` 等字段 400）；未认领该店铺返回 403；不改变现有审核状态与榜单数据 |

### 5. 管理后台新增接口（`/api/admin/**` 需 `admin / super_admin`，未登录 401、普通用户 403）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/shop-claims?status=&keyword=&page=&pageSize=` | 商家认领申请 / 已认证商家列表（支持 `pending / approved / rejected / revoked`；返回店铺信息、申请人、审核人与认证标识；附带状态计数） |
| PATCH | `/api/admin/shop-claims/:id/approve` | 通过认领申请（仅 `pending`；绑定店铺到申请人、自动驳回同店其他待审核申请、向申请人发送站内通知；一店仅一个 `approved`） |
| PATCH | `/api/admin/shop-claims/:id/reject` | 驳回认领申请，body：`{ reviewNote(1–500) }`（必填），向申请人发送通知 |
| PATCH | `/api/admin/shop-claims/:id/revoke` | 解除已认证商家的认领关系（仅 `approved`），向申请人发送通知 |
| GET | `/api/admin/follows?keyword=&userId=&page=&pageSize=` | 关注关系只读列表 |
| DELETE | `/api/admin/messages/:id` | 删除被举报的违规私信，并将相关待处理举报标记为已处理（仅用于举报处理） |
| GET | `/api/admin/dashboard` | 数据概览，新增 `postTotal / publishedPosts / commentTotal / pendingReports / userTotal / followTotal / pendingShopClaims / verifiedMerchantTotal / conversationTotal / messageTotal` |

### 6. 商家认领状态枚举

| 状态 | 含义 |
|---|---|
| `pending` | 待审核（提交后默认） |
| `approved` | 已通过（店铺绑定申请人账号，公开显示「已认证商家」；每店仅一个） |
| `rejected` | 已驳回（`reviewNote` 必填） |
| `revoked` | 已解除认领（原已认证商家关系被管理员解除） |

### 7. 公开展示与响应字段补充（v0.8.0）

- 公开店铺列表 / 详情新增 `isVerifiedMerchant: boolean`（存在 `approved` 认领记录时为 `true`），用于展示「已认证商家」标识；公开接口仍只返回 `published` 且分类 `active` 店铺。
- 帖子响应新增 `images: string[]`、`category`、`isPinned: boolean`、`isFeatured: boolean`；`isPinned` 帖子在公开列表优先展示。
- 管理后台移除任何对普通用户私信内容的开放入口；私信内容仅在举报列表（`GET /api/admin/reports?targetType=message`）中作为被举报内容展示。

## 八、评分、平台测评、自动榜单与帖子管理接口（v0.9.0）

所有接口统一返回 `{ "code": 0, "message": "ok", "data": ... }`；公开接口只返回 `published` 且分类 `active` 的店铺，未登录访问需登录接口返回 `401`，普通用户访问管理接口返回 `403`，管理接口要求 `admin / super_admin`。全局 `ValidationPipe` 开启白名单：未在 DTO 声明的字段（如 `rating`、`ranking`、`author_name`）一律 `400`。

### 1. 用户评分与评价

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/shops/:id/ratings?page=&pageSize=` | 公开 | 店铺评分与评价列表（分页）；仅返回 `status = active` 的评分；响应含 `list / total / page / pageSize / totalPages / averageScore / ratingCount / distribution`；单条含 `id / shopId / userId / user { id, nickname, avatarUrl } / userNickname / score / review / status / createdAt / updatedAt` |
| GET | `/api/shops/:id/rating-summary` | 公开（携带 Token 返回本人评分） | 实时汇总：`averageScore`（保留 2 位小数，别名 `averageRating`，**无有效评分时为 `null`**）、`ratingCount`（别名 `count`，无评分为 `0`）、`distribution`（键 `"1","1.5",…,"5"` 的计数对象）、`starDistribution`（`[{ score, count }]`）、`user_rating`（别名 `currentUserRating / userRating / myRating`，无则为 `null`）；仅统计 `status = active`；无有效评分时不得显示 `0.0`，前端显示「暂无评分」 |
| GET | `/api/shops/:id/admin-rating` | 公开 | 平台测评汇总：`score` / `averageScore`（无测评时 `null`）、`count`、`adminRatingCount`、`comment`、`ratings`（管理员测评列表）、`currentAdminRating`（携带管理员 Token 时返回本人测评）；平台测评单独展示，不代替学生评分 |
| POST | `/api/shops/:id/ratings` | 登录 | 提交评分与评价，body：`{ score(1–5 整数，仅接受 1/2/3/4/5), review?(≤1000 字) }`；同一用户对同一店铺仅一条有效评分，重复提交 `409`；`score` 非整数（含小数 / 半星 / 布尔值）或超出范围 `400`；账号被禁止评分（`profiles.can_rate = false` 或 `user_admin_status.rating_allowed = false`）时 `403`；未设置昵称返回 `400「请先在个人资料中完善昵称」`；返回评分记录与最新 `summary` |
| PATCH | `/api/shops/:id/ratings` | 登录（本人） | 修改自己的评分 / 评价，body：`{ score?, review? }`（至少一项）；仅能修改当前登录用户的评分；未见记录 `404`；评分被管理员隐藏或删除后返回 `403`；返回评分记录与最新 `summary` |
| DELETE | `/api/shops/:id/ratings` | 登录（本人） | 删除自己的评分与评价（物理删除），删除后实时重算平均分 / 人数 / 分布；未见记录 `404`，被管理员处理 `403`；返回 `{ deleted: true, shopId, summary }` |

- `shop_ratings.status`：`active`（正常，计入公开统计与榜单）/ `hidden`（管理员隐藏）/ `deleted`（管理员软删除，可恢复）；`hidden_reason / handled_by / handled_at` 记录处理原因、处理管理员与处理时间。
- 公开响应不返回 `hidden_reason / handled_by / handled_at`；前端评分只接受 `score / review`，不得提交 `rating / ranking / author_name` 或伪造 `userId`；昵称由后端按当前登录账号 `profiles.nickname` 写入并展示（未设置显示「未设置昵称」），不显示「匿名用户 / 匿名同学」。
- 评分变化（提交 / 修改 / 删除 / 隐藏 / 恢复）后，`/rating-summary` 与自动榜单读取时实时重算，无需手动刷新缓存。
- 店铺列表 / 详情 / 榜单中的 `rating`、`ratingSummary { averageScore, ratingCount }` 同样只取 `active` 用户评分；无有效评分时 `rating = null`、`averageScore = null`、`ratingCount = 0`（不使用旧 `shops.rating` 列或默认 / 模拟评分）。

### 2. 管理员平台测评（与用户评分分开存储）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/admin/shops/:id/admin-rating` | 管理员 | 查看某店铺平台测评汇总与当前管理员自己的测评（返回结构同公开接口，含 `currentAdminRating`） |
| POST | `/api/admin/shops/:id/admin-rating` | 管理员 | 设置平台测评，body：`{ score(1–5 整数，仅接受 1/2/3/4/5), comment?(≤1000 字), reason(必填) }`；同一管理员同店仅一条，重复 `409`；写入 `shop_rating_audit`（`action=admin_rating_create`，`rating_id=NULL`） |
| PATCH | `/api/admin/shops/:id/admin-rating` | 管理员 | 修改当前管理员的平台测评，body：`{ score?, comment?, reason(必填) }`；仅修改本人测评，不影响普通用户评分；写入审计（`admin_rating_update`） |
| DELETE | `/api/admin/shops/:id/admin-rating` | 管理员 | 删除当前管理员的平台测评，`reason` 必填（请求体或 query `?reason=`）；写入审计（`admin_rating_delete`）；返回 `{ deleted: true, shopId, id }` |

- 平台测评存储于 `admin_shop_ratings`（`(shop_id, admin_id)` 唯一）；管理员不能通过任何接口修改 `shop_ratings.score`。
- 所有管理端平台测评写操作均需填写 `reason`（≤500 字），缺失返回 `400`；普通用户调用返回 `403`，未登录 `401`。

### 3. 管理员评分审核、恶意评分处理与审计

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/admin/ratings?status=&shopId=&keyword=&minScore=&maxScore=&page=&pageSize=` | 管理员 | 评分 / 评价审核列表（含 `active / hidden / deleted`），返回评分、用户、店铺、处理原因、处理人与处理时间及 `summary` 统计 |
| GET | `/api/admin/ratings/stats` | 管理员 | 评分统计：`total / active / hidden / deleted / averageScore / platformRatingTotal / platformShopTotal / restrictedUserTotal` |
| GET | `/api/admin/ratings/:id` | 管理员 | 单条评分详情（含 `audit` 审计记录） |
| PATCH | `/api/admin/ratings/:id/hide` | 管理员 | 隐藏疑似恶意评分，body：`{ reason(必填, 1–500) }`；仅 `active` 可隐藏；不修改分值；写入审计（`hide`）并发送站内通知 |
| DELETE | `/api/admin/ratings/:id` | 管理员 | 软删除疑似恶意评分（`status = deleted`），body：`{ reason(必填) }`；不修改分值；写入审计（`delete`）并发送站内通知；管理后台执行二次确认 |
| PATCH | `/api/admin/ratings/:id/restore` | 管理员 | 恢复 `hidden / deleted` 评分为 `active`，body：`{ reason(必填) }`；写入审计（`restore`）并发送站内通知；恢复后重新计入平均分与榜单 |
| GET | `/api/admin/ratings/:id/audit` | 管理员 | 单条评分审计记录数组（`action / oldScore / newScore / reason / operatorId / operatorRole / createdAt`） |
| GET | `/api/admin/shops/:id/rating-audit?page=&pageSize=` | 管理员 | 店铺维度评分审计分页列表（含用户评分与平台测评操作） |
| PATCH | `/api/admin/users/:id/rating-permission` | 管理员 | 限制 / 恢复用户评分权限，body：`{ ratingAllowed? / canRate? / allowed?: boolean, reason(必填, ≤500) }`（`?reason=` 亦可）；写入 `user_admin_status.rating_allowed`、`profiles.can_rate` 与 `admin_operation_logs`；被限制用户提交 / 修改 / 删除评分返回 `403` |
| GET | `/api/admin/operation-logs?action=&entityType=&keyword=&page=&pageSize=` | 管理员 | 操作日志（合并 `shop_rating_audit` 与 `admin_operation_logs` 新列 `admin_id / action / target_type / target_id / reason / created_at`，含评分审核、平台测评、榜单、帖子、用户禁言 / 封禁等操作）；别名 `GET /api/admin/logs` |

- `shop_rating_audit` 记录：`operatorId / operatorRole / shopId / ratingId（平台测评为空）/ action / oldScore / newScore / reason / createdAt`；用户自身提交 / 修改 / 删除评分也会记录（`operatorRole=user`、`action=create|update|user_delete`）。
- 管理员不能直接修改用户评分分值；普通用户不能删除他人评分（仅可操作自己的评分记录）。
- 处理结果通过 `notifications`（`type = rating_moderation`）通知评分作者。
- **评分举报**：登录用户通过 `POST /api/reports` 提交 `{ targetType: 'rating', targetId: <评分ID>, reason }` 举报公开店铺下他人的 `active` 评分（不能举报自己的评分；已隐藏 / 已删除 / 非公开店铺评分不可举报）；管理员在 `GET /api/admin/reports?targetType=rating` 查看举报列表（`target` 含评分、评价、店铺与评分用户信息），评分审核列表返回每条评分 `pendingReports` 待处理举报数，`GET /api/admin/ratings/:id` 返回 `reports` 举报记录与 `pendingReports`；管理员隐藏 / 删除评分后，该评分相关 `pending` 举报自动标记为 `resolved` 并记录处理人；用户自行删除评分时相关待处理举报同步标记 `resolved`。

### 4. 自动榜单

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/rankings?page=&pageSize=&sortBy=` | 公开 | 已发布榜单分页（仅 `status = published`）；返回 `type / isAuto / ruleConfig / calculationNote / calculationRule / itemCount` |
| GET | `/api/rankings/:id` | 公开 | 已发布榜单详情，含后端实时计算的 `items`（`rank / score / metrics / shop`，仅 `published` 店铺）；未发布 / 不存在 `404` |
| GET | `/api/rankings/:id/items` | 公开 | 已发布榜单条目：`{ rankingId, type, calculationNote, calculationRule, total, list }`；自动榜单条目由后端实时计算，前端只能展示后端返回的 `rank / score` |
| POST | `/api/admin/rankings` | 管理员 | 创建自动榜单，body：`{ title, description?, coverImage?, sort?, type?(默认 high_score), ruleConfig?, reason? }`；`status` 默认 `draft`，传 `published` 或 `type=manual` 返回 `400`；拒绝手动指定店铺 / 名次字段 |
| PUT / PATCH | `/api/admin/rankings/:id` | 管理员 | 编辑标题 / 简介 / 封面 / 排序值 / 类型 / 规则；自动榜单规则变更后自动刷新公开 `calculationNote`（显式传 `calculationNote` 时使用自定义） |
| GET | `/api/admin/rankings/:id/preview` | 管理员 | 按当前规则实时预览自动榜单排名（不写入条目），返回 `preview: true` 与 `items` |
| POST | `/api/admin/rankings/:id/publish` | 管理员 | 发布榜单，body 可含 `{ reason? }`；自动榜单需至少一家符合规则的已上架店铺，否则 `400`；写入操作日志 |
| POST | `/api/admin/rankings/:id/offline` | 管理员 | 下架榜单（`status = offline`），公开接口不可见；写入操作日志 |
| GET | `/api/admin/rankings/:id` | 管理员 | 榜单详情（自动榜单返回规则与实时计算条目；历史手工榜单返回既有条目） |
| DELETE | `/api/admin/rankings/:id` | 管理员 | 删除榜单并清理条目 |
| POST/PATCH/DELETE `/api/admin/rankings/:id/items...` | 管理员 | 仅历史手工榜（`type=manual`）可用；对自动榜单调用返回 `400`（自动榜单不能手动添加 / 修改 / 排序 / 移除条目） |

- 榜单类型 `type`：`high_score` 高分榜 / `popular` 人气榜 / `recent_good` 好评榜 / `editor_pick` 编辑推荐榜；历史 `manual` 仅存量保留，禁止新建。
- `ruleConfig` 字段：`categoryId`（分类）、`minRatingCount`（最少评分人数）、`limit`（榜单数量 1–50）、`timeRangeDays`（时间范围，好评榜默认 30）、`includeAdminRating`（高分榜是否计入平台测评，默认 `false`；编辑推荐榜固定 `true`）、`userWeight / adminWeight`（综合分权重，默认 0.7 / 0.3）、`favoriteWeight / viewWeight / ratingWeight`（人气榜权重，默认 3 / 1 / 2）、`calculationNote`（公开计算说明）。
- 高分榜默认仅统计普通用户评分（`status = active`）；`includeAdminRating = true` 时按公开公式 `学生有效评分均分 × userWeight% + 平台测评均分 × adminWeight%` 计算并返回 `calculationNote`；**无有效用户评分或评分人数不足 `minRatingCount` 的店铺不能进入高分榜**；编辑推荐榜仅按管理员的平台测评均分排序，与高分榜区分；自动榜单返回的店铺 `rating / ratingSummary` 只取用户 `active` 评分实时结果（无有效评分为 `null` / `0` 人）。
- 公开榜单只返回 `published` 店铺；店铺下架后下一次读取实时移除；评分隐藏 / 删除 / 恢复或变化后实时重算。完整规则见 [`docs/ranking.md`](./ranking.md)。

### 5. 帖子管理（置顶有效期与加精）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/admin/posts?status=&keyword=&id=&page=&pageSize=` | 管理员 | 全部帖子列表（含作者、点赞 / 评论数、待处理举报数、置顶与加精信息） |
| PATCH | `/api/admin/posts/:id/hide` | 管理员 | 隐藏违规帖子，自动取消置顶并记录操作日志 |
| PATCH | `/api/admin/posts/:id/restore` | 管理员 | 恢复被隐藏 / 删除的帖子，取消置顶并记录操作日志 |
| DELETE | `/api/admin/posts/:id` | 管理员 | 删除 / 下架违规帖子（`status = hidden`），同步下架关联投票、处理待处理举报、取消置顶并记录操作日志 |
| POST | `/api/admin/posts/:id/pin` | 管理员 | 置顶帖子，body 可含 `{ expiresAt? (ISO 时间), pinExpiresAt?, expiresInHours?, expiresInDays?, reason? }`；不传有效期表示长期置顶；`pinned=false` 等价取消置顶；仅 `published` 帖子可置顶，隐藏或删除帖子返回 `400`；写入操作日志 |
| DELETE | `/api/admin/posts/:id/pin` | 管理员 | 取消置顶（query `reason?`）；写入操作日志 |
| PATCH | `/api/admin/posts/:id/pin` | 管理员 | 兼容旧接口，body：`{ pinned: boolean }` |
| POST | `/api/admin/posts/:id/feature` | 管理员 | 加精帖子，body 可含 `{ featured?, reason? }`；仅 `published` 帖子可加精；写入操作日志 |
| DELETE | `/api/admin/posts/:id/feature` | 管理员 | 取消加精（query `reason?`）；写入操作日志 |
| PATCH | `/api/admin/posts/:id/feature` | 管理员 | 兼容旧接口，body：`{ featured: boolean }` |

- 置顶有效期存入 `posts.pin_expires_at`；过期后自动取消置顶（服务读取列表 / 详情时清理过期置顶），响应 `isPinned` 仅对 `published` 且未过期的置顶为 `true`，并返回 `pinExpiresAt`。
- 公开帖子列表 `GET /api/posts` 置顶帖子（未过期）优先显示，并展示置顶 / 加精标识；普通用户不能置顶或加精。
- 管理后台操作日志记录操作人、对象、动作、原因与时间（`admin_operation_logs`）。

### 6. 权限与统一响应（v0.9.0 补充）

- 游客：可访问 `GET /api/shops/:id/ratings`、`/rating-summary`、`/admin-rating`、`/api/rankings`、`/api/rankings/:id`、`/api/rankings/:id/items` 以及公开帖子 / 评论 / 店铺；不能发帖、评论、评分、投票、关注或发送私信（写接口均返回 `401`）。
- 普通用户：仅可提交 / 修改 / 删除自己的评分；访问 `/api/admin/**` 返回 `403`；不能设置平台测评、不能删除他人评分、不能置顶 / 加精帖子、不能访问用户管理接口。
- 管理员：可隐藏 / 删除 / 恢复评分、设置平台测评、限制用户评分权限、管理榜单 / 帖子 / 评价 / 用户；所有写操作校验 `admin / super_admin` 并记录审计 / 操作日志；管理操作必须填写原因（缺失返回 `400`）。
- 公开接口不得返回 `pending / rejected / offline` 店铺；公开评分不得返回已被隐藏 / 删除的评分；所有响应不含手机号、邮箱（仅本人资料接口返回本人邮箱）、密码、登录凭证、私信正文。

### 7. 后台用户管理接口（v0.9.0 修订）

所有接口要求管理员（`admin / super_admin`）；**未登录返回 `401`，普通用户返回 `403`**。写操作必须填写 `reason`（≤500 字，缺失返回 `400`），并写入 `admin_operation_logs`。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/users?keyword=&status=&createdFrom=&createdTo=&page=&pageSize=` | 用户列表：`id / userId / nickname / avatarUrl / role / createdAt / lastLoginAt / status / accountStatus / ratingAllowed / canRate / mutedUntil / postCount / commentCount / ratingCount / reportCount / violationCount / stats`；`keyword` 支持昵称或用户 ID；`status` 支持 `active / muted / banned`；不返回手机号、邮箱、密码、登录凭证 |
| GET | `/api/admin/users/:id` | 用户详情（同上字段 + 状态原因 / 更新时间 / 最近操作管理员） |
| GET | `/api/admin/users/:id/posts` | 该用户发布的帖子（分页，含状态 / 置顶 / 加精等） |
| GET | `/api/admin/users/:id/comments` | 该用户发表的评论（分页） |
| GET | `/api/admin/users/:id/ratings` | 该用户的评分记录（分页，含状态 / 隐藏原因 / 处理人 / 处理时间） |
| GET | `/api/admin/users/:id/reports` | 该用户的举报记录（其提交的举报与被举报内容；`message` 类型内容脱敏为「私信内容仅双方可见，管理员不可查看」） |
| GET | `/api/admin/users/:id/audit` | 该用户的违规记录与操作日志（禁言 / 封禁 / 评分权限 / 评分审核 / 帖子处理记录） |
| PATCH | `/api/admin/users/:id/rating-permission` | 禁止 / 恢复评分权限：`{ ratingAllowed? / canRate? / allowed?: boolean, reason(必填) }`；同步 `user_admin_status.rating_allowed` 与 `profiles.can_rate` |
| PATCH | `/api/admin/users/:id/mute` | 禁言：`{ reason(必填), mutedUntil? / expiresAt? / durationHours? / durationDays? }`；无截止时间表示手动永久禁言；`status = muted`；被禁言用户不能发帖 / 评论 / 评分 / 投票 / 发私信，仍可登录浏览 |
| PATCH | `/api/admin/users/:id/unmute` | 解除禁言：`{ reason(必填) }`；`status = active`、`muted_until = NULL` |
| PATCH | `/api/admin/users/:id/ban` | 封禁：`{ reason(必填) }`；`status = banned`；被封禁用户不能登录，已有 Token 调用非公开接口返回 `403` |
| PATCH | `/api/admin/users/:id/unban` | 解除封禁：`{ reason(必填) }`；`status = active` |

- 管理员不能修改用户密码、不能查看私信正文、不能导出用户敏感数据；历史帖子 / 评论 / 评分默认保留，如需处理违规内容需单独调用帖子 / 评论 / 评分管理接口。
- 禁言 / 封禁状态为 `muted` 且 `muted_until` 已过期时自动按 `active` 处理（无需手工解除）；封禁 / 禁言校验在服务层、JWT 守卫与 RLS `is_account_write_allowed / is_account_rating_allowed` 同时生效。
- 管理员角色只能由数据库配置（`UPDATE profiles SET role='super_admin' WHERE id='...'`），`profiles.role` 受数据库触发器 `trg_profiles_role_guard` 与列权限保护，前端不能提交 `role / status`。

---

## v0.9.0 增量 · 功能聚合与消息提醒（2026-12-29）

统一响应仍为 `{ "code": 0, "message": "ok", "data": ... }`；未登录访问个人接口返回 `401`，普通用户访问 `/api/admin/**` 返回 `403`。

### 1. 站内通知与未读

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/notifications?page=&pageSize=&unreadOnly=&group=&type=` | 登录 | 仅返回自己的通知；`group = all / interaction / system`（默认 `all`），`type` 可按类型筛选；返回 `list / total / page / pageSize / totalPages / unreadCount / notificationUnreadCount / messageUnreadCount / totalUnreadCount` |
| GET | `/api/notifications/unread-count` | 登录 | 返回 `{ unreadCount, notificationUnreadCount, messageUnreadCount, totalUnreadCount }`，未读数量以服务端数据库计算为准 |
| PATCH | `/api/notifications/:id/read` | 登录 | 单条已读；仅能操作自己的通知，他人通知返回 `404` |
| PATCH | `/api/notifications/read-all` | 登录 | 全部已读，返回 `{ updatedCount }` |
| GET | `/api/notifications/stream?token=<accessToken>` | 登录 | 实时提醒 SSE 连接（也支持 `Authorization: Bearer`），推送 `connected / notification / message / unread` 事件；心跳 15 秒，断线由客户端自动重连 |
| GET | `/api/notification-settings` | 登录 | 获取通知设置（首次访问自动初始化默认开启） |
| PATCH | `/api/notification-settings` | 登录 | 可更新 `commentEnabled / likeEnabled / replyEnabled / followEnabled / merchantClaimEnabled / announcementEnabled`；`ratingReviewEnabled / accountPenaltyEnabled` 为系统通知，传入 `false` 返回 `400`（不可关闭） |

- 通知类型：`comment` 评论、`like` 点赞、`reply` 回复、`follow` 关注 / 关注对象新帖、`merchant_claim` 商家认领、`rating_review` 评价审核、`account_penalty` 账号处罚、`announcement` 社区公告；历史 v0.8 通知（`follow_post / shop_claim / rating_moderation`）保持可读。
- 通知字段：`id / userId / type / title / content / relatedType / relatedId / relatedUuid / extra / isRead / readAt / createdAt`；`extra` 携带跳转所需附加信息（如 `{ postId, commentId }`、`{ shopId, claimId, status }`、`{ ratingId, shopId, action }`）。
- 点击跳转：`relatedType = post` → 帖子详情；`shop` → 店铺详情；`shop_rating` → 我的评价并定位评分；`shop_claim` → 商家认领记录；`user` → 用户主页；`announcement` → 展示公告正文。
- 同一事件只生成一条通知：`notifications(user_id, type, event_key)` 唯一索引（`event_key IS NOT NULL`）配合 `ON CONFLICT DO NOTHING`；同一用户重复点赞 / 关注不会重复生成，已读通知不会重复提醒；用户关闭对应类型后不再写入；账号处罚 / 评价审核始终写入。
- 游客不能接收或读取个人通知；用户只能查看和操作自己的通知；管理员通过 `/api/admin/notifications` 查看通知发送记录（不含手机号、邮箱、密码与登录凭证）。

### 2. 私信（保留并增强实时提醒）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/conversations` | 登录 | 仅返回自己参与的会话（对方昵称、最后消息、未读数） |
| POST | `/api/conversations` | 登录 | `{ userId? / recipientId? }` 创建或获取会话；禁止向自己发起 |
| GET | `/api/conversations/:id/messages?page=&pageSize=` | 登录 | 仅会话参与者可读；非参与者返回 `403 / 404`；管理员不能查看 |
| POST | `/api/conversations/:id/messages` | 登录 | 第一版仅文本 `content`（1–2000 字）；`sender_id / senderId` 由后端按当前登录用户生成，前端传入一律忽略；禁言 / 封禁用户返回 `403` |

- 新私信通过已建立的 SSE 连接向对方推送 `message` 事件（含会话 ID、消息 ID、发送者昵称与文本摘要），移动端 / H5 刷新会话列表、聊天记录与底部未读角标；未读数通过 `GET /api/notifications/unread-count` 重新以服务端结果校准。
- 管理员无会话 / 私信查询接口；举报记录中的私信正文固定脱敏为「私信内容仅双方可见，管理员不可查看」；数据库 RLS 已移除管理员读取 `conversations / conversation_participants / messages` 的策略。

### 3. 我的评价

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/ratings/mine` | 登录 | 仅返回当前登录用户自己的评分与评价（含店铺名、状态、隐藏原因），用于「我的 → 我的评价」页面 |

### 4. 管理后台公告与通知记录（需 `admin / super_admin`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/notifications?type=&userId=&keyword=&page=&pageSize=` | 通知发送记录（仅昵称、通知内容、已读状态、时间；不含敏感信息） |
| GET | `/api/admin/notifications/announcements?page=&pageSize=` | 社区公告发布记录（标题、内容、发布人昵称、送达人数、时间） |
| POST | `/api/admin/notifications/announcements` | 发布社区公告：`{ title(1–120), content(1–1000) }`；向未关闭公告通知的普通用户写入 `announcement` 通知（每用户每条公告仅一条），返回 `{ id, title, content, createdBy, createdAt, recipientCount }` |

- 管理后台新增「公告与通知」页面；保留举报记录、评价审核、帖子管理、商家认领、榜单管理、用户管理；管理员不能修改用户评分分值、不能直接指定榜单第一名、不能查看普通用户私信、不显示手机号 / 邮箱 / 密码 / 登录凭证。
- 实时连接客户端规则：登录后建立 SSE，断线指数退避自动重连（最长 30 秒）并提供 15 秒轮询降级；前台显示轻量 toast，后台尝试系统通知（需浏览器授权）；未读角标 > 99 显示 `99+`，新通知到达时消息图标轻微提示并平滑增加数字。

---

## v0.9.2 增量 · 站内短信与测试账号删除（2026-12-29）

### 1. 站内短信（`/api/notifications` 增量）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/notifications/:id` | 登录 | 仅返回当前用户自己的单条通知详情（含 `category / itemType / itemTypeLabel / status / result / reason / relatedLabel / detailPath / detailLabel`）；他人或不存在返回 `404` |
| GET | `/api/notifications` | 登录 | 新增返回 `interactionUnreadCount / systemUnreadCount`；响应字段新增 `category ('system' | 'interaction')` 与结构化短信字段 |

- 分类：互动 = `comment / like / reply / follow / follow_post`；站内短信 = `shop_review / merchant_claim / shop_review / report_result / rating_review / rating_moderation / rating_appeal / account_penalty / announcement`；私信仍为会话与消息接口。
- 管理员处理结果自动生成站内短信：店铺审核、商家认领、举报处理、评价隐藏 / 删除 / 恢复、评价申诉、账号处罚；管理员后台成功提示「已通过站内短信通知用户」。
- 驳回必须填写原因；通过（店铺审核 / 认领 / 评价申诉）可填写可选说明 `reviewNote / reason`；举报处理 `PATCH /api/admin/reports/:id` 新增可选 `reason`（`rejected` 必填、`resolved` 选填），写入 `reports.handle_note`。
- 通知设置：`merchantClaimEnabled / announcementEnabled / ratingReviewEnabled / accountPenaltyEnabled / systemEnabled` 固定为不可关闭（传 `false` 返回 `400「站内短信与账号处罚等必要消息不可关闭」`）；`commentEnabled / likeEnabled / replyEnabled / followEnabled` 可由用户开关。
- 防重复：沿用 `notifications(user_id, type, event_key)` 唯一索引 + `ON CONFLICT DO NOTHING`；管理员重复相同操作不重复发送。
- 隐私：通知不包含管理员内部备注、其他用户手机号 / 邮箱 / 登录凭证。

### 2. 评价申诉（需登录）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/ratings/mine` | 登录 | 返回 `status`（`active / hidden / deleted`）与最新 `appeal: { id, status, reviewNote, createdAt, handledAt } | null` |
| POST | `/api/ratings/:id/appeal` | 登录 | 仅本人 `hidden / deleted` 评价可申诉；`{ reason (1–500) }`；同评价仅允许一个 `pending` 申诉（冲突 `409`） |
| GET | `/api/ratings/appeals/mine` | 登录 | 仅返回本人的申诉记录 |
| GET | `/api/admin/rating-appeals?status=&page=&pageSize=` | 管理员 | 评分申诉列表与计数 `counts: { pending, approved, rejected }` |
| PATCH | `/api/admin/rating-appeals/:id` | 管理员 | `{ status: 'approved' | 'rejected', reason? }`；`rejected` 必须填写原因；`approved` 恢复 `shop_ratings.status = 'active'` 并重算评分；结果写入 `rating_appeal` 站内短信与审计 |

### 3. 测试账号删除（仅管理员）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| PATCH | `/api/admin/users/:id/test-account` | 管理员 | `{ isTestAccount: boolean, reason }`；管理员账号禁止标记；写入 `admin_operation_logs`（`user_mark_test / user_unmark_test`） |
| GET | `/api/admin/users/:id/delete-impact` | 管理员 | 删除影响范围：`user / counts / formalContent / canDelete / blockReason / backupNote`；不返回手机号、邮箱、密码、登录凭证 |
| DELETE | `/api/admin/users/:id` | 管理员 | `{ reason (必填), confirm: true }`；仅允许明确标记且无正式内容的测试账号；事务内先写入 `account_deletion_logs` 与 `account_deletion_backups`，再清理账号资料 / 登录账号 / 帖子 / 评论 / 评分 / 点赞 / 收藏 / 通知 / 举报 / 私信等关联数据；不删除店铺、榜单与正式评价数据 |
| POST | `/api/admin/users/batch-delete` | 管理员 | `{ userIds: UUID[] (1–50), reason (必填), confirm: true }`；返回 `{ deletedCount, results, mode: 'batch' }`；任一账号不可删除则整批拒绝 |
| GET | `/api/admin/users/deletion-logs?page=&pageSize=` | 管理员 | 删除记录：管理员、目标账号、处理方式、原因、影响摘要与时间；不返回备份快照内容 |

- 正式内容判定：`publishedPosts / publishedComments / activeRatings / submittedShops > 0` 时禁止物理删除，提示使用停用或注销；正式用户（`is_test_account = false`）与管理员账号禁止物理删除。
- 现有停用（封禁 / 禁言）、评分权限限制、注销（退出登录）功能保留；现有接口字段不变（仅新增字段与接口）。

---

## v0.9.3 增量 · 社区投票举报与后台处理（2026-12-29）

### 1. 用户端投票与举报（`/api/votes`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/votes` | 公开 | 投票列表（游客可浏览；返回投票、选项、票数、百分比、是否已投） |
| GET | `/api/votes/:id` | 公开 | 投票详情与结果（新增 `post: { id, title, status }` 字段，原字段保持不变） |
| POST | `/api/votes` | 登录 | 创建投票（可关联自己的帖子；至少 2 个、最多 10 个选项） |
| POST | `/api/votes/:id/options/:optionId` | 登录 | 投票（同一用户同一投票只能投一次；游客 `401`） |
| POST | `/api/votes/reports` | 登录 | 举报投票 / 投票选项 / 所属帖子 / 投票评论；`body: { targetType: poll \| option \| post \| comment, targetId, pollId?, reasonType, reason? }` |
| GET | `/api/votes/reports/mine?pollId=` | 登录 | 仅返回当前登录用户自己的举报记录与状态（不返回他人举报） |

举报规则：
- 举报原因 `reasonType`：`spam` 垃圾广告 / `false_info` 虚假信息 / `violation` 违规内容 / `malicious_inducement` 恶意诱导 / `personal_attack` 人身攻击 / `other` 其他；选择 `other` 时必须填写 `reason`（≤500 字）。
- 同一用户对同一举报对象（`reporter_id + target_type + target_id`）仅允许一条 `pending / accepted` 有效举报，重复提交返回 `409`；已驳回 / 已处理后允许重新提交。
- 举报对象校验：`option` 必须属于所属投票；`post` / `comment` 必须属于该投票关联帖子且处于公开状态。
- 前端请求仅接受上述字段（全局白名单校验），传入 `status / handleNote / handledBy` 等管理员字段返回 `400`。
- 游客仅可浏览：创建投票、投票、提交举报均返回 `401`。

### 2. 管理后台投票举报（仅 `admin / super_admin`）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/admin/poll-reports?status=&targetType=&pollId=&keyword=&page=&pageSize=` | 管理员 | 举报工单列表与分页；返回投票、选项（含票数）、所属帖子、举报人、举报状态、举报原因、处理说明、处理人与时间 |
| PATCH | `/api/admin/poll-reports/:id` | 管理员 | `{ status: 'accepted' \| 'rejected', reason? }`；受理可填可选说明，驳回必须填写原因；同一事务更新举报工单并发送 `poll_report_result` 站内短信 |
| POST | `/api/admin/polls/:id/hide` | 管理员 | `{ reason }`（必填）；隐藏投票，关联待处理举报统一标记为 `resolved` 并发送站内短信 |
| POST | `/api/admin/polls/:id/restore` | 管理员 | `{ reason? }`；恢复投票展示并写入操作日志 |
| DELETE | `/api/admin/polls/:id` | 管理员 | `{ reason (必填), confirm: true }`；事务内同步删除投票选项、投票记录并处理举报记录，不删除所属帖子 |
| DELETE | `/api/admin/polls/:pollId/options/:optionId` | 管理员 | `{ reason (必填), confirm: true }`；同步删除该选项对应的投票记录并处理针对该选项的举报，不删除投票本身 |
| DELETE | `/api/admin/polls/:pollId/post` | 管理员 | `{ reason (必填), confirm: true }`；下架所属帖子并隐藏关联投票，不物理删除帖子、评论与投票历史数据 |
| GET | `/api/admin/polls/delete-impact?targetType=poll\|option\|post&pollId=&optionId=&postId=` | 管理员 | 删除前影响范围：投票选项、投票记录、待处理举报、关联举报、关联帖子、帖子评论与清理说明 |

- 权限：未登录返回 `401`，普通用户返回 `403`。
- 管理员不能修改票数，也不能替用户投票（无相关接口）。
- 删除操作必须传 `confirm: true` 与原因，否则返回 `400`；管理员仅可处理举报、隐藏 / 恢复 / 删除投票等管理动作。
- 事务与通知：处理举报、隐藏投票、删除投票 / 选项 / 所属帖子均在事务内更新 `poll_reports` 并写入 `notifications (type = 'poll_report_result')`；短信包含举报对象、处理结果、原因、时间与详情入口，进入「消息 → 站内短信」，并沿用 `event_key` 防重复。
- 所有处理动作写入 `admin_operation_logs`：`poll_report_accept / poll_report_reject / poll_hide / poll_restore / poll_delete / poll_option_delete / poll_post_delete`。

---

## v0.9.4 增量 · 健康检查与性能诊断（2026-12-29）

### 1. 健康检查（公开）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health` | 平台探活；返回 `status / service / version / time / uptimeSec / startedAt / database{status,latencyMs} / pool / coldWindowSec / totalRequests / totalQueries / avgQueriesPerRequest / recent{cold,warm}`；数据库异常时返回 `503` 且 `status=degraded` |
| GET | `/api/health` | 同上，由 `TransformInterceptor` 包装为 `{ code, message, data }` |

- `database.latencyMs` 为服务端执行 `SELECT 1` 的往返耗时，用于判断「数据库往返慢」而不是「查询慢」。
- `recent.cold` / `recent.warm`：冷启动（进程启动 60 秒内或空闲 10 分钟后首个请求）与热请求的 p50 / p95 / max / 平均响应字节数。
- `avgQueriesPerRequest`：平均每请求 SQL 条数，用于发现 N+1 / 循环查询。

### 2. 性能诊断（仅管理员）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/diagnostics/metrics?slowLimit=` | 进程内统计：按路由聚合 `count / p50 / p95 / max / avgBytes / lastStatus`，`slowest` 最近最慢 15 个请求，`slowQueries` 超过 `DB_SLOW_MS`（默认 200ms）的 SQL 摘要，`cold / warm` 分布 |
| GET | `/api/admin/diagnostics/pool` | 连接池配置、`pg_stat_activity` 连接数、`pg_stat_user_tables` 的表行数 / 顺序扫描 / 索引扫描 / 表大小 |

- 未登录 `401`，普通用户 `403`；统计只保存在进程内，重启清空，不写库、不落盘。
- 请求日志：超过 `SLOW_REQUEST_MS`（默认 800ms）的请求打印 `慢接口 METHOD ROUTE STATUS xxms xxB`；超过 `DB_SLOW_MS` 的 SQL 打印 `慢查询 xxms`，日志不含参数值。

### 3. 性能相关环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `DB_POOL_MAX` | `10` | 连接池上限（原为 5） |
| `DB_POOL_IDLE_MS` | `30000` | 空闲连接回收时间 |
| `DB_SLOW_MS` | `200` | 慢查询阈值，超过即计入诊断 |
| `SLOW_REQUEST_MS` | `800` | 慢接口日志阈值 |
| `PUBLIC_CACHE_TTL_MS` | `30000` | 公开只读接口短缓存时长；`0` 关闭 |

---

## v0.9.5 增量 · 帖子板块（2026-12-30）

### 1. 公开接口

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/post-boards` | 公开 | 仅返回 `status = active` 的板块，按 `sortOrder` 倒序；字段 `id / name / description / icon / sortOrder / status / requireApproval / postCount` |
| GET | `/api/posts?boardId=` | 公开 | 帖子列表新增 `boardId` 筛选；响应新增 `board: { id, name, currentName, icon, status, isActive }` |
| GET | `/api/posts/:id` | 公开 | 同上返回 `board` 字段 |

- **历史帖子显示规则**：帖子创建时把当时的板块名称写入 `posts.board_name_snapshot`；`board.name` 返回快照名（历史帖子保持原名），`board.currentName` 返回板块当前名称。板块改名不影响历史帖子展示。
- 发帖 `POST /api/posts` 新增**必填** `boardId`，后端校验板块存在且 `active`；板块名称由后端写入，前端提交 `boardName` 会被全局白名单拒绝（400）。
- 编辑 `PATCH /api/posts/:id` 支持可选 `boardId`（仅可改为启用中的板块）。

### 2. 管理接口（仅 `admin / super_admin`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/posts?boardId=` | 帖子管理列表新增按板块筛选（板块 ID），响应 `board` 字段 |

| GET | `/api/admin/post-boards?status=&keyword=` | 全部板块（含停用），返回关联帖子数 `postCount` / `publishedPostCount`、创建人昵称 |
| POST | `/api/admin/post-boards` | 新增板块：`name(1–20) / description(≤200) / icon / sortOrder(0–999) / status / requireApproval`；重名返回 409 |
| PATCH | `/api/admin/post-boards/:id` | 编辑名称 / 简介 / 图标 / 排序 / 状态 / `requireApproval`，可选 `reason` 写入操作日志 |
| PATCH | `/api/admin/post-boards/reorder` | `{ ids: number[] }` 按数组顺序重排（第一个最靠前） |
| GET | `/api/admin/post-boards/:id/delete-impact` | 删除前影响范围：`counts.posts / counts.publishedPosts / canDelete / blockReason / note` |
| DELETE | `/api/admin/post-boards/:id` | `{ reason(必填), confirm: true }`；板块下存在任意帖子时返回 400「只能停用不能删除」 |

- 权限：未登录 401，普通用户 403；改名、启停、排序、删除均写入 `admin_operation_logs`（`post_board_create / update / enable / disable / reorder / delete`）。
- `requireApproval` 为预留配置字段，当前不改变帖子发布状态（`posts` 暂无待审核状态）。

---

## v0.9.6 增量 · 板块级发帖审核（2026-12-30）

### 1. 发帖与可见性

- 板块 `require_approval = true` 时，`POST /api/posts` 创建的帖子 `status = pending`（待审核），**不进入公开列表、不推送粉丝通知**；`require_approval = false` 时仍为 `published`。
- 帖子状态扩展为 `published / hidden / pending（待审核）/ rejected（已驳回）`。
- 公开列表 `GET /api/posts` 与榜单等只返回 `published`；`GET /api/posts/:id` 对 `pending / rejected` 仅**作者本人与管理员**可见，其他访问返回 404。
- `GET /api/posts/mine` 返回本人全部状态（含审核中 / 已驳回），响应新增 `reviewNote`（驳回原因）与 `reviewedAt`。
- `PATCH /api/posts/:id`：作者可编辑 `pending / rejected` 帖子；在需要审核的板块内编辑内容后重新进入 `pending`，驳回帖修改后同样重新提交审核。

### 2. 管理端审核队列

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/posts?status=pending` | 待审核队列；`status` 支持 `published / hidden / pending / rejected`，可叠加 `boardId` 与关键词筛选 |
| PATCH | `/api/admin/posts/:id/review` | `{ action: 'approve' \| 'reject', reason? }`；仅 `pending` 可审核；`reject` 必填原因（≤300 字） |

- 审核通过 → `published` 并公开展示；驳回 → `rejected`，`review_note` 作为作者可见的驳回原因。
- 审核结果在同一事务内写入 `post_review` 站内短信（事项类型「帖子审核」，含结果、原因与详情入口），并写入 `admin_operation_logs`（`post_approve / post_reject`）。
- 权限：未登录 401，普通用户 403。

## v0.9.7 增量 · 统一审核中心与评分交互（2026-12-30）

### 1. 统一审核中心（需审核员 `reviewer` / 运营 `operator` / `admin` / `super_admin`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/review/overview` | 工作台概览：`pending / todayNew / highPriority / overdue` 与按类型待办 `byType[]` |
| GET | `/api/admin/review/queue` | 统一队列，聚合 `shop / dish / price / shop_edit / report / appeal / poll_report`；参数 `type / status / shopId / submitter / from / to / keyword / page / pageSize` |
| GET | `/api/admin/review/next` | 下一条待审核（`type / currentKey / shopId`），用于「审核后跳到下一条」 |
| GET | `/api/admin/review/shops/:id` | 店铺聚合审核页：店铺信息、当前人均、待审核推荐菜、人均建议合并统计、店铺修改、举报、申诉、历史记录 |
| PATCH | `/api/admin/review/items/:type/:id` | 单条处理：`approve / reject / approve_with_changes / hide / delete / duplicate / merge`；驳回原因必填（≤300） |
| POST | `/api/admin/review/batch` | 批量处理（最多 50 条）：`approve / reject / hide / duplicate`；批量驳回统一原因必填；人均建议不支持批量通过 |
| GET | `/api/admin/review/reject-reasons` | 常用驳回原因（按类型返回 `all` + 该类型） |
| GET / PUT | `/api/admin/review/draft` | 读取 / 保存审核草稿（`scope` 默认 `review_center`） |

规则：

- 队列项 `status` 统一为 `pending / approved / rejected / hidden / deleted / duplicate / merged`；`priority = high` 表示举报类待办或超过 24 小时，`overdue = true` 表示超过 48 小时
- 审核员仅可通过 / 驳回 / 标记重复 / 合并；隐藏、删除、修改后通过、确认正式人均需运营及以上角色（`403`）
- 通过推荐菜写入 `dishes`（同店同名只保留一条）；通过人均建议写入 `shops.price` 并置 `avg_price_source = 'suggestion'`；通过店铺修改仅更新名称 / 位置 / 人均 / 营业时间 / 简介 / 标签
- 删除为逻辑删除（`status = deleted`），合并记录 `merged_into_id`，均不物理删除原始数据
- 每次处理在同一事务内更新状态、正式数据、`admin_operation_logs`（含 `old_value / new_value`）与站内短信（`type = suggestion_review`，进入「消息 → 站内短信」）
- 站内短信只包含店铺名称、事项类型、处理结果、原因、时间与详情入口，不含内部来源、管理员备注或其他用户个人信息

### 2. 用户提交（需登录）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/shops/:id/dish-suggestions` | 推荐菜建议 `{ name, price?, note? }`，固定 `pending` |
| POST | `/api/shops/:id/avg-price-suggestions` | 人均建议 `{ amount, note? }`，固定 `pending` |
| POST | `/api/shops/:id/edit-requests` | 店铺修改申请 `{ payload, note? }`，仅允许名称 / 位置 / 人均 / 营业时间 / 简介 / 标签 |

### 3. 评分接口变化

- 首次评分：`POST /api/shops/:id/ratings`（body 仅 `score` 1–5 整数 + 可选 `review`）
- 修改评分：`PATCH /api/shops/:id/ratings/me`（新增，等价旧 `PATCH /api/shops/:id/ratings`）
- 删除评分：`DELETE /api/shops/:id/ratings/me`（新增，等价旧 `DELETE /api/shops/:id/ratings`）
- 同一用户对同一店铺仅一条有效评分；前端不得提交 `user_id`；未选择星级时前端禁用提交 / 保存按钮
- 公开接口不返回 `avg_price_source / avg_price_updated_by / reviewed_by` 等管理字段

### 4. 发帖接口变化

- `POST /api/posts` 与 `PATCH /api/posts/:id` 移除 `category` 字段（传入将被白名单拒绝），发帖只提交 `boardId`；历史帖子分类保持不变
