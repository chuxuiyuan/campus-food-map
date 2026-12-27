# 校园美食地图 · REST API 清单（v0.2.0-test）

> 基础前缀：`/api`　|　文档：Swagger UI `/api/docs`（旧 `/docs` 302 跳转；OpenAPI JSON `/api/docs-json`）；是否开放由 `SWAGGER_ENABLED` 控制，非生产默认开启、生产默认关闭
> 健康检查：`GET /health`（根路径，Render 探活）返回 `{ status: 'ok', service, version, time }`；`GET /api/health` 返回统一响应 `{ code, message, data }`，`data` 内含 `{ status, service, version, time }`
> 接口测试顺序与完整 curl 示例：[`docs/api-testing.md`](./api-testing.md)
> 鉴权：JWT Bearer（`Authorization: Bearer <token>`），`JWT_EXPIRES_IN=7d`
> 字段校验：`class-validator` DTO（`whitelist: true`、`forbidNonWhitelisted: true`）

## 一、约定

### 1. 统一响应

```json
{ "code": 0, "message": "ok", "data": {} }
```

错误：

```json
{ "code": 401, "message": "未登录或登录已过期", "data": null }
```

| `code` | HTTP | 含义 |
|---|---|---|
| `0` | 200 / 201 | 成功 |
| `400` | 400 | 参数校验失败（`message` 为首条错误说明） |
| `401` | 401 | 未携带 Token、Token 无效或过期、密码错误 |
| `403` | 403 | 已登录但角色权限不足 |
| `404` | 404 | 资源不存在或未上架 |
| `409` | 409 | 唯一键冲突（用户名、分类名）或分类仍被店铺使用 |
| `413` | 413 | 上传文件超过大小上限（默认/最大 5MB，可由 `MAX_FILE_SIZE` 调小） |
| `429` | 429 | 触发限流（全局 120 次/分钟，登录 10 次/分钟） |
| `500` | 500 | 服务器内部错误 |

### 2. 分页

请求：`page`（默认 1，≥1）、`pageSize`（默认 10，1–100）。
响应 `data`：

```json
{ "list": [], "total": 0, "page": 1, "pageSize": 10, "totalPages": 0 }
```

### 3. 时间与数值

- 时间：ISO 8601（`2026-12-28T00:00:00.000Z`）
- `price` / `rating`：响应为 `number`（TypeORM `numeric` 字符串转数字）
- 管理端写操作不返回 `password_hash`；任何接口均不返回密码哈希

## 二、公开接口（只读已上架）

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/health` | 公开 | 根路径健康检查（Render 探活），返回 `{ status: 'ok', service, version, time }` |
| GET | `/api/health` | 公开 | 健康检查，返回统一结构，`data` 为 `{ status, service, version, time }` |
| GET | `/api/categories` | 公开 | 启用分类（`status='active'`），按 `sort` 升序 |
| GET | `/api/shops` | 公开 | 只返回 `status='published'` 且分类 `active` 的店铺；支持搜索、分类、排序、分页 |
| GET | `/api/shops/:id` | 公开 | 仅 `published` 店铺详情（含 `dishes`）；否则 404 |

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
        "category": { "id": 1, "name": "快餐" },
        "location": "一食堂一楼",
        "price": 12,
        "rating": 4.5,
        "businessHours": "10:00-20:00",
        "tags": ["下饭", "鸡肉"],
        "description": "分量比较足",
        "imageUrl": "",
        "status": "published",
        "dishes": [{ "id": 1, "name": "黄焖鸡", "price": 12, "description": "", "sort": 0 }],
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

### GET `/api/shops/:id`

- `published` → 返回店铺对象（含 `category`、`dishes`）
- `pending` / `offline` / 不存在 → `404 {"code":404,"message":"店铺不存在或已下架","data":null}`

## 三、认证接口

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| POST | `/api/auth/login` | 公开 | 账号密码登录，返回 `{ token, admin }` |
| GET | `/api/auth/profile` | JWT | 当前登录管理员信息 |
| POST | `/api/auth/change-password` | JWT | 修改密码（校验原密码） |

### POST `/api/auth/login`

请求：

```json
{ "username": "admin", "password": "your-admin-password" }
```

成功：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "admin": { "id": 1, "username": "admin", "role": "super_admin" }
  }
}
```

失败：`401 {"code":401,"message":"用户名或密码错误","data":null}`（不区分账号不存在与密码错误）。

### POST `/api/auth/change-password`

```json
{ "oldPassword": "your-current-password", "newPassword": "NewPassword123" }
```

- 新密码至少 8 位、包含字母与数字；成功后旧 Token 仍可用至过期，建议前端跳回登录页重新登录。

## 四、管理接口（全部 JWT，`Authorization: Bearer <token>`）

全局 `JwtAuthGuard` + `RolesGuard`；缺失/失效 Token → 401；需要 `super_admin` 的接口（分类删除）普通 `admin` → 403。

### 1. 数据概览

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/dashboard` | 店铺总数、已上架、待审核、已下架；分类总数；最近新增 5 条店铺（按创建时间倒序） |

响应 `data`：

```json
{
  "shopTotal": 10,
  "published": 8,
  "pending": 1,
  "offline": 1,
  "categoryTotal": 8,
  "recentShops": [{ "id": 1, "name": "一食堂黄焖鸡", "status": "published", "categoryName": "快餐", "price": 12, "rating": 4.5, "createdAt": "...", "updatedAt": "..." }]
}
```

### 2. 店铺管理

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/shops` | 列表：`keyword`、`status`（`pending/published/offline`）、`categoryId`、`sort`、`order`、分页；返回全部状态 |
| POST | `/api/admin/shops` | 新增，默认 `status='pending'`（DTO 可显式传 `published`） |
| GET | `/api/admin/shops/:id` | 详情（含 `dishes`、`category`） |
| PUT | `/api/admin/shops/:id` | 全量更新（`dishes` 传入则整体替换） |
| DELETE | `/api/admin/shops/:id` | 删除（级联删除菜品） |
| PATCH | `/api/admin/shops/:id/status` | 上架 / 下架：`{ "status": "published" \| "offline" }`（也支持 `pending`） |

新增/更新请求体：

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
  "status": "pending",
  "dishes": [
    { "name": "黄焖鸡", "price": 12, "description": "招牌", "sort": 0 }
  ]
}
```

字段校验：

| 字段 | 规则 |
|---|---|
| `name` | 必填，1–100 字符 |
| `categoryId` | 必填，整数，且分类存在（不存在 400） |
| `location` | 可选，≤200 字符 |
| `price` | 可选，数字，≥0，≤999999.99 |
| `rating` | 可选，数字，0–5，保留 1 位小数 |
| `businessHours` | 可选，≤100 字符 |
| `tags` | 可选，字符串数组，每项 ≤20 字符，最多 20 个 |
| `description` | 可选，字符串 |
| `imageUrl` | 可选，≤500 字符 |
| `status` | 可选，枚举 `pending` / `published` / `offline` |
| `dishes[]` | 可选；`name` 必填 ≤100；`price` ≥0；`description` ≤500；`sort` 整数 |

### 3. 分类管理

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/categories` | 全部分类（含 `inactive`），按 `sort` 升序，并返回各分类下店铺数 `shopCount` |
| POST | `/api/admin/categories` | 新增：`{ name, icon?, sort?, status? }` |
| PUT | `/api/admin/categories/:id` | 更新：`name/icon/sort/status` 任意子集 |
| DELETE | `/api/admin/categories/:id` | 删除；分类下存在店铺时 `409`；需 `super_admin` |

### 4. 图片上传

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| POST | `/api/upload` | JWT | `multipart/form-data`，字段名 `file`，单文件最大 5MB |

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
- `MAX_FILE_SIZE` 默认 `5242880`，超过 5MB 的配置仍按 5MB 执行；生产环境必须配置 HTTPS 的 `PUBLIC_BASE_URL` 或使用 Render 自动注入的 `RENDER_EXTERNAL_URL`，且不能为 `localhost` / `127.0.0.1`，否则上传接口返回 500 配置错误。

### 5. 数据备份与恢复（JSON 导入导出）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/data/export` | 导出全部店铺（含 `category` 名称字符串、`dishes`、`status`），字段兼容 v0.1 JSON |
| POST | `/api/admin/data/import` | 导入 JSON 数组：`{ "shops": [...], "overwrite": true }`；按 `id` 更新，无 `id` 新增，`category` 按名称匹配或自动创建；返回 `{ created, updated, skipped }` |

### 6. Swagger

- `/api/docs`：Swagger UI（Bearer 认证已配置，可右上角 Authorize 填 Token 直接调试管理接口）；旧 `/docs` 302 跳转
- `/api/docs-json`：OpenAPI 3 JSON
- 开关：`SWAGGER_ENABLED=true|false`；未设置时非生产开启、生产关闭（生产未显式开启时 `/api/docs` 返回 404）
- 生产环境（`NODE_ENV=production`）CORS 仅放行 `CORS_ORIGIN` 白名单中的域名（兼容旧 `CORS_ORIGINS`，`CORS_ORIGIN` 优先），忽略 `*`，不放行 `localhost` / `127.0.0.1`
- 标签分组：`auth`、`public`、`admin-shops`、`admin-categories`、`upload`、`admin-dashboard`、`admin-data`

## 五、用户端访问策略（App / H5）

1. 用户端为**原生 UniApp 页面**（首页 `pages/index/index`），不使用 `<web-view>`、不加载任何本地 `index.html`；所有数据通过 `uni.request` 请求 NestJS API。
2. `baseUrl` 优先级：设置页保存的接口地址 > 环境变量 `VITE_API_BASE_URL` > 未配置（不硬编码 `localhost`/`127.0.0.1`，直接回退缓存 / 示例数据）。
   - 开发环境：`app/.env.development`（由 `.env.development.example` 复制，不入库）或 `.env.local` 填写电脑局域网 IP，如 `http://192.168.1.100:3000/api`；
   - 正式环境：`app/.env.production` 或 Cloudflare Pages 环境变量填写线上后端的 HTTPS 地址（当前为 `https://campus-food-map-api-production.up.railway.app/api`）；生产构建会校验 HTTPS 且拒绝 `localhost` / `127.0.0.1`；
   - 只填协议 + 主机 + 端口时自动补 `/api`；未配置时请求立即失败并走离线回退。
3. 启动时 `GET /api/shops?pageSize=100&sort=default&order=desc`（服务端单页上限 100，超过 100 家时按 `page` 自动翻页取全量），同时请求 `GET /api/categories` 缓存分类名（`campus_food_categories`）：
   - 成功：写入本地缓存（`campus_food_shops`）与元信息 `campus_food_meta`（`source='api'`、`syncedAt`、`apiBase`）；
   - 失败（网络异常 / 超时 / 5xx / 未配置地址）：读取本地缓存并显示「离线缓存 · 最后同步 …」；无缓存时回退内置示例数据（`source='sample'`，来自 `app/src/data/sample-shops.json`）。
   - 自动同步最短间隔 60 秒；首页「刷新数据」、下拉刷新、设置页「刷新线上数据」会强制同步。
4. 详情页按 `id` 请求 `GET /api/shops/:id`，成功后回写缓存；失败（离线 / 超时 / 404）回退缓存。
5. 收藏仅保存在本地（`campus_food_favorites`，存店铺 id 列表），不依赖后端；店铺数据经 `campus_food_shops` 注入 `isFavorite`；随机推荐仅从当前筛选结果中抽取。
6. 设置页提供：刷新线上数据、设置接口地址、导出本地收藏 JSON（`campus-food-favorites-YYYYMMDD.json`）、导入 JSON（文件 / 粘贴 / 剪贴板）、清除店铺缓存（保留收藏）、查看版本。
7. JSON 导入合并到本地缓存并标记 `source='import'`；60 秒内首页不自动覆盖，手动刷新或超过 60 秒后的同步以线上 `published` 数据为准。
