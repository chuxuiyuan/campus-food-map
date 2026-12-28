# 校园食集（Campus Eats） · REST API 清单（v0.7.0）

> 基础前缀：`/api`　|　文档：Swagger UI `/api/docs`（旧 `/docs` 302 跳转；OpenAPI JSON `/api/docs-json`）；是否开放由 `SWAGGER_ENABLED` 控制，非生产默认开启、生产默认关闭
> 健康检查：`GET /health`（根路径，云平台探活）返回 `{ status: 'ok', service, version, time }`；`GET /api/health` 返回统一响应 `{ code, message, data }`，`data` 内含 `{ status, service, version, time }`；v0.7.0 起 `version` 为 `"0.7.0"`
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

- 成功返回结构同注册（`session` + `user`，`user.role` 来自 `profiles`）。
- 失败：`401 {"code":401,"message":"邮箱或密码错误","data":null}`；邮箱未验证 401；超过 10 次/分钟返回 429。
- 管理员与普通用户使用同一登录接口，管理后台登录后前端与后端两次校验 `role`：`admin / super_admin` 进入管理后台；普通用户登录管理后台会被拒绝并跳转用户端；普通用户访问 `/api/admin/**` 返回 403，未登录返回 401。管理员不开放注册，角色仅由数据库 `profiles.role` 配置。

### POST `/api/auth/refresh`

```json
{ "refreshToken": "v1.Mr..." }
```

成功返回新的 `session` + `user`；`refreshToken` 失效返回 401「登录已过期，请重新登录」。

### POST `/api/auth/logout`

需登录。调用 Supabase Auth 注销当前云端会话（撤销 refresh token），返回 `{ "loggedOut": true }`；客户端同时清理本地会话，但保留本地收藏缓存。

### GET / PATCH `/api/auth/profile`

- GET 返回 `{ id, nickname, avatarUrl, role, email, createdAt, updatedAt }`。
- PATCH 请求体可传 `{ "nickname": "新昵称", "avatarUrl": "https://..." }`（至少一项；昵称 1–20 字符，头像需以 `https://`、`http://` 或 `/uploads/` 开头，≤ 500 字符）。
- 普通用户只能查看与修改自己的资料；`role` 不在可修改字段内（DTO 白名单 + 数据库列权限 + RLS 三重约束）。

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
- 存储：`server/uploads/YYYYMM/<uuid>.<ext>`（`UPLOAD_DIR` 可改），不使用用户原始文件名；静态访问 `/uploads/YYYYMM/<uuid>.<ext>`；`uploads/` 已加入 `.gitignore`
- 响应：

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

- 非法类型 → `400 {"code":400,"message":"仅支持 jpg/jpeg/png/webp 图片","data":null}`；字段名不是 `file` → `400 {"code":400,"message":"上传字段名应为 file 且仅支持单张图片","data":null}`；超过上限 → `413 {"code":413,"message":"图片大小不能超过 5MB","data":null}`（默认 5MB）。
- `MAX_FILE_SIZE` 默认 `5242880`，超过 5MB 的配置仍按 5MB 执行；生产环境必须配置 HTTPS 的 `PUBLIC_BASE_URL` 或使用 Render 自动注入的 `RENDER_EXTERNAL_URL`（Railway 需显式配置 `PUBLIC_BASE_URL`），且不能为 `localhost` / `127.0.0.1`，否则上传接口返回 500 配置错误。

### 7. 数据备份与恢复（JSON 导入导出）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/data/export` | 导出全部店铺（含 `category` 名称字符串、`dishes`、`status`、`reviewNote`、`reviewedAt`、`reviewedBy`），字段兼容 v0.1 JSON |
| POST | `/api/admin/data/import` | 导入 JSON 数组：`{ "shops": [...], "overwrite": true }`；按 `id` 更新，无 `id` 新增，`category` 按名称匹配或自动创建；`status` 仅接受 `pending/published/rejected/offline`，缺省为 `pending`；返回 `{ created, updated, skipped }` |

> 导出/导入只覆盖店铺（含菜品）与分类，不包含榜单、评价与投票；榜单在「榜单管理」中维护，评价与投票在「评价与投票」中管理。删除店铺会级联删除其菜品、榜单条目、评价与投票记录。

### 8. Swagger 与 CORS

- `/api/docs`：Swagger UI（Bearer 认证已配置，可右上角 Authorize 填 Token 直接调试管理接口）；旧 `/docs` 302 跳转
- `/api/docs-json`：OpenAPI 3 JSON（`version: 0.7.0`）
- 开关：`SWAGGER_ENABLED=true|false`；未设置时非生产开启、生产关闭（生产未显式开启时 `/api/docs` 返回 404）
- 生产环境（`NODE_ENV=production`）CORS 仅放行 `CORS_ORIGIN` 白名单中的域名（兼容旧 `CORS_ORIGINS`，`CORS_ORIGIN` 优先），忽略 `*`，不放行 `localhost` / `127.0.0.1`
- Swagger 标签分组：`公开接口`、`auth`、`店铺管理`、`榜单管理`、`评价与投票管理`、`admin-categories`、`upload`、`admin-dashboard`、`admin-data`

## 五、社区、投票与举报接口（v0.7.0）

所有接口返回统一响应 `{ "code": 0, "message": "ok", "data": ... }`；公开接口携带有效 Token 时会附加个性化字段（如 `likedByMe` / `myOptionId`），游客请求不带 Token 也能访问。

### 帖子

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/posts?page=1&pageSize=10&keyword=` | 公开 | 帖子列表，仅 `status=published`；返回作者、点赞数、评论数、`likedByMe`、关联已上架店铺摘要、`hasVote` |
| GET | `/api/posts/mine?page=1&pageSize=10&keyword=` | 登录 | 我的帖子（含管理员下架的 `hidden` 状态），仅返回当前用户发布 |
| GET | `/api/posts/:id` | 公开 | 帖子详情，仅 `published` 可见，其余 404 |
| POST | `/api/posts` | 登录 | 发布帖子，body：`{ title(1–120), content(1–5000), shopId? }`；`user_id / author_id` 取自当前登录用户，`author_name` 由后端读取 `profiles.nickname` 生成，`status` 固定 `published`；`shopId` 只能关联已上架且分类启用的店铺；前端传入 `author_name / authorName` 会被忽略；`userId / authorId` 等未授权字段返回 400；账号无昵称返回 400「请先在个人资料中完善昵称后再发帖」 |
| PATCH | `/api/posts/:id` | 登录（仅作者） | 编辑自己的帖子，body 可含 `title / content / shopId`；`author_name` 同步刷新为当前资料昵称；非作者返回 403 |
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
| POST | `/api/reports` | 登录 | 举报帖子或评论，body：`{ targetType: 'post' | 'comment', targetId, reason(1–500) }`；默认 `status=pending`，由管理员处理 |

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
