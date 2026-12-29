# 校园食集（Campus Eats） · 榜单规则（v0.9.0）

> 适用版本：v0.9.0 起。榜单排名全部由**后端按规则实时计算**，前端只能展示后端返回的 `rank` / `score`，不得自行排序或伪造排名；管理员**不能直接指定第一名**，也不能手动修改自动榜单的店铺或顺序。

## 一、榜单类型

| 类型 `type` | 名称 | 数据来源 | 说明 |
|---|---|---|---|
| `high_score` | 高分榜 | 普通用户评分 `shop_ratings`（仅 `status = active`） | 默认只统计用户评分；是否计入平台测评由规则 `includeAdminRating` 决定 |
| `popular` | 人气榜 | 收藏 `favorites` + 浏览 `shops.view_count` + 评价（有效评分数量 + 已发布旧评价 `reviews`） | 按权重计算热度分 |
| `recent_good` | 好评榜 | 近期有效评分（`created_at >= NOW() - timeRangeDays`，`status = active`） | 按近期均分排序 |
| `editor_pick` | 编辑推荐榜 | 管理员平台测评 `admin_shop_ratings` | 与高分榜严格区分：**不使用普通用户评分**，按平台测评均分排序 |
| `manual` | 历史手工榜 | 旧版 `ranking_items` | 仅保留 v0.8 及以前存量数据；v0.9.0 起禁止新建手工榜 |

## 二、通用筛选与准入

1. **店铺状态**：只统计 `shops.status = 'published'` 且所属分类 `categories.status = 'active'` 的店铺；店铺被下架 / 隐藏 / 重新变为 `pending` 后**实时从公开榜单移除**。
2. **分类 `categoryId`**：可选，限定某个启用分类；为空表示全部分类。
3. **最少评分人数 `minRatingCount`**：
   - 高分榜 / 好评榜默认 1（且强制有效评分人数 > 0）；评分人数不足该值或**无有效用户评分**的店铺**不能进入高分榜 / 好评榜**；
   - 编辑推荐榜按平台测评条数判断（至少 1 位管理员测评）；无平台测评的店铺不能进入编辑推荐榜；
   - 人气榜默认 0（可选限制）。
4. **榜单数量 `limit`**：默认 10，范围 1–50，超出部分截断。
5. **时间范围 `timeRangeDays`**：好评榜默认 30 天，范围 1–3650；人气榜保留该配置但当前按累计收藏 / 浏览 / 评价计算。
6. **并列排序**：按得分降序 → 次要指标（评分人数 / 平台测评数 / 收藏数）降序 → 人气榜再按浏览数降序 → 店铺 ID 升序，保证结果稳定、可复现。

## 三、各榜单计算方式（写入接口公开字段 `calculationNote`）

### 1. 高分榜 `high_score`

- 默认（`includeAdminRating = false`）：
  - `score = AVG(shop_ratings.score)`，仅 `status = 'active'`；
  - 至少有 `minRatingCount` 人评分（且有效评分人数 > 0）；**无有效用户评分的店铺不得进入高分榜**；评分人数为 0 的评分汇总返回 `null`，前端显示「暂无评分」；
  - 榜单返回的店铺 `rating / ratingSummary` 只取用户 `active` 评分实时结果（无有效评分时为 `null` / `ratingCount: 0`），不使用旧 `shops.rating` 列或模拟评分；
  - 账号评分权限（`user_admin_status.rating_allowed / profiles.can_rate`）只阻止后续新增 / 修改评分，不改变其既有 `active` 评分的历史统计；管理员隐藏 / 删除评分后才从统计与榜单中剔除。
- 计入平台测评（`includeAdminRating = true`）：
  - 公开计算方式（必须展示给用户）：  
    `综合分 = 学生有效评分均分 × userWeight% + 平台测评均分 × adminWeight%`
  - 默认 `userWeight = 0.7`、`adminWeight = 0.3`，可按比例调整（非负且不能同时为 0）；
  - 若该店铺暂无平台测评，则按学生均分计；
  - 接口响应、榜单详情与 `/api/rankings/:id/items` 均返回 `calculationNote` / `calculationRule`，前端必须展示。
- **隐藏、删除或恢复评分后**，下次读取榜单时实时重新计算；删除用户评分、管理员隐藏 / 删除评分均立即影响排序与准入。

### 2. 人气榜 `popular`

- `score = 收藏数 × favoriteWeight + 浏览量 × viewWeight + 评价数 × ratingWeight`
- 默认权重：`favoriteWeight = 3`、`viewWeight = 1`、`ratingWeight = 2`；
- 评价数 = `status = 'active'` 的用户评分数 + `reviews.status = 'published'` 的历史评价数；
- 浏览量为店铺公开详情访问次数 `shops.view_count`（后端递增，仅影响计数，不覆盖店铺数据）；
- 得分 ≤ 0 的店铺不进入榜单。

### 3. 好评榜 `recent_good`

- 统计时间窗口：`shop_ratings.created_at >= NOW() - timeRangeDays` 且 `status = 'active'`；
- `score = 近 N 天有效评分均分`，需满足 `recentCount >= minRatingCount`；
- 评分被隐藏 / 删除 / 恢复或时间窗口滑出后自动重算。

### 4. 编辑推荐榜 `editor_pick`

- 数据来源：`admin_shop_ratings`（管理员平台测评，与用户评分**分开存储**）；
- `score = AVG(admin_shop_ratings.score)`，按平台测评均分从高到低排序；
- 管理员通过设置 / 修改 / 删除平台测评间接影响排序，且每次操作必须填写原因并写入审计表；
- **不能手动指定第一名**：自动榜单不支持手动添加 / 移除 / 调整条目接口（调用返回 400）。

## 四、榜单生命周期与权限

- 创建：`POST /api/admin/rankings`（默认草稿 `draft`，`type` 默认 `high_score`，拒绝手工榜与未知字段）；
- 编辑规则：`PUT/PATCH /api/admin/rankings/:id`（支持 `type / ruleConfig / calculationNote / title / description / sort`）；
- 发布：`POST /api/admin/rankings/:id/publish`（自动榜单需至少一家符合条件的已上架店铺，否则 400）；
- 下架：`POST /api/admin/rankings/:id/offline`（下架后公开接口不可见）；
- 公开接口：`GET /api/rankings`、`GET /api/rankings/:id`、`GET /api/rankings/:id/items`，仅返回 `status = 'published'` 的榜单及 `published` 店铺；
- 权限：所有管理接口校验 `admin / super_admin`（未登录 401，普通用户 403）；操作写入 `admin_operation_logs`。

## 五、管理者禁止事项

- 禁止直接修改普通用户评分分值（仅可隐藏、删除、恢复疑似恶意评分，且必须填写原因）；
- 禁止直接指定榜单第一名或手工调整自动榜单顺序；
- 禁止在公开榜单中返回 `pending / rejected / offline` 店铺；
- 禁止前端提交 `rating` / `ranking` / `author_name` 等字段或自行计算展示排名。
