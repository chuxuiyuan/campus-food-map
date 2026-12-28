---
alwaysApply: false
globs: admin/**/*
---

# 管理后台规则 · Vue 3 + Element Plus + Vite

> 适用于 `admin/` 目录；通用硬约束与项目总纲见根目录 `AGENTS.md` 与 `.trae/rules/project_rules.md`。

## 代码组织与接口调用

- 使用 Vue 3 `<script setup>` + Composition API（JavaScript，不引入 TypeScript）；页面放在 `admin/src/views/`，路由在 `admin/src/router/index.js` 注册，布局为 `admin/src/layout/AdminLayout.vue`。
- 所有请求通过 `admin/src/api/request.js` 导出的 axios 实例：自动携带 `Authorization: Bearer <token>`（`localStorage` 键 `campus_admin_token`），成功时已解包返回 `data`，业务失败与网络错误已统一 `ElMessage` 提示。
- 按领域在 `admin/src/api/` 新建或扩展模块（`shops.js`、`categories.js`、`rankings.js`、`community.js`、`data.js` 等），不要在页面里直接写 `axios` 或硬编码完整 URL。
- 401 会清理 token 并派发 `campus:unauthorized` 事件跳转登录；不要绕过登录守卫或在本地存储中保存密码。
- 管理后台不直接访问数据库、不内嵌 SQL；所有读写经 REST API。接口基址由 `VITE_API_BASE_URL` 决定，留空时走 Vite 代理 `/api`、`/uploads` → `http://127.0.0.1:3000`。
- 禁止在前端代码中写死账号密码、Token、线上接口地址或密钥；`VITE_*` 环境变量会进入构建产物，只能放公开配置。

## 业务规则与状态展示

- 店铺状态固定为 `pending`（待审核）/ `published`（已通过）/ `rejected`（已驳回）/ `offline`（已下架）；来源固定为 `user`（用户提交）/ `admin`（管理员）。状态文案、标签样式与筛选选项需保持一致。
- 审核操作遵循后端状态机：通过仅 `pending / rejected` 可用；驳回必须填写原因（1–500 字）并展示原因；下架用于已上架店铺；`offline` 需「重新提交审核」再通过；删除店铺 / 下架 / 删除评价等破坏性操作必须二次确认。
- 待审核列表展示用户提交优先（后端已排序）；列表与详情显示来源列、脱敏设备标识（仅展示后端返回值，不自行拼接或请求原始设备号）。
- 榜单只能添加 `published` 店铺；发布前展示后端校验失败原因，不要在前端绕过发布前检查；公开接口只返回 `published` 数据。
- 编辑已上架 / 已驳回店铺前提示「修改后需重新审核」，保存后刷新为待审核状态。
- 用户评价隐藏 / 恢复 / 回复（0–300 字，空字符串清除回复） / 删除按后端接口语义执行；删除需二次确认。

## 界面与交互规范

- 延续暖调杂志编辑风：使用 `admin/src/styles/tokens.css` 中的 `--cf-*` 变量与 Element Plus 主题覆写；不要引入纯黑 `#000`、生硬灰线或重黑阴影，不新增与现有色板冲突的颜色。
- 排版：标题 Noto Serif SC，正文 Plus Jakarta Sans + Noto Sans SC；价格、评分、时间、计数使用等宽数字（`.num` 或 `tabular-nums`）。
- 图标统一使用 `admin/src/components/AppIcon.vue`（`icons.js` 中 24 网格、1.5px 描边线性 SVG），不使用 Emoji 或位图图标；需要新图标时在 `icons.js` 增补路径后再引用。
- 按钮优先使用 `CfButton`（药丸按钮 + 内嵌圆形图标底托）；页面头部沿用 `eyebrow / h1 / p + page-head__actions` 结构，内容面板沿用 `panel / panel__inner / panel-body`。
- 交互遵循 Ant Design 规范：间距 4n（4/8/12/16/20/24/32…）、控件高度 32/40/52、点击热区 ≥ 40px；表单要有校验与中文提示，列表要有加载态、空态、分页与筛选重置。
- 表格列宽需在 1440px 宽度下不出现横向溢出；操作列较多时使用 `fixed="right"` 并保持按钮语义清晰。
- 错误提示与成功反馈使用中文，与现有 `ElMessage` / `ElMessageBox` 风格一致；不要静默吞掉异常（确需静默时在请求配置中显式设置 `silent: true`）。

## 构建与验证

- 开发：`cd admin && npm run dev`（端口 5173，监听 `0.0.0.0`）。
- 构建：`cd admin && npm run build`，产物输出到 `admin/dist/`（`base: './'`，`public/_redirects` 会复制到产物根目录）。
- 生产部署通过 `VITE_API_BASE_URL` 指向线上 HTTPS 接口后重新构建，禁止把本地代理地址写入源码或构建配置。
- 改动后至少验证：构建通过；对应页面在 1440 宽度无横向溢出；列表筛选 / 分页 / 加载态 / 空态正常；破坏性操作有二次确认；接口失败有中文提示；`git status` 不含 `dist/` 与 `.env`。
