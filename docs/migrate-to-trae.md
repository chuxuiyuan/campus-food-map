# 迁移到 Trae（AI 编程助手）操作手册

> 适用版本：**校园食集（Campus Eats） v0.5.0**
> 官方规则文档：[docs.trae.ai/ide/rules](https://docs.trae.ai/ide/rules) ｜ [docs.trae.cn/work_rules](https://docs.trae.cn/work_rules)
> 本文所述菜单路径以 Trae 官方文档为准；不同版本界面措辞可能略有差异，以实际界面为准。

---

## 目录

- [一、迁移前准备](#一迁移前准备)
- [二、方式一：从 GitHub 克隆（推荐）](#二方式一从-github-克隆推荐)
- [三、方式二：打开本地已有目录](#三方式二打开本地已有目录)
- [四、启用 AGENTS.md（关键一步）](#四启用-agentsmd关键一步)
- [五、Trae 原生项目规则（可选进阶）](#五trae-原生项目规则可选进阶)
- [六、本地环境准备](#六本地环境准备)
- [七、启动三端开发服务](#七启动三端开发服务)
- [八、迁移验收清单](#八迁移验收清单)
- [九、常见问题排查](#九常见问题排查)
- [十、协作与提交规范](#十协作与提交规范)
- [十一、不使用 Trae 时的回退路径](#十一不使用-trae-时的回退路径)

---

## 一、迁移前准备

### 1.1 确认仓库可访问

```bash
# 远程地址（已配置）
git remote -v
# origin  https://github.com/chuxuiyuan/campus-food-map.git
```

匿名克隆探测（返回 200 表示公开仓库；返回 404 表示私有仓库需登录）：

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://api.github.com/repos/chuxuiyuan/campus-food-map
```

> ⚠️ **当前远程仓库为 Public（公开）**。若要改为 Private：
> GitHub 仓库 → Settings → General → Danger Zone → Change visibility → Change to private。
> 仓库若为私有，克隆时需提供 GitHub 账号或 Personal Access Token。

### 1.2 确认本地待推送的提交

```bash
cd campus-food-map
git log --oneline -3
git status          # 应为 nothing to commit, working tree clean
```

> 本地若有未推送提交（`git log --oneline origin/main..HEAD` 有输出），**先推送再迁移**，
> 否则 Trae 克隆到的是旧版本。

### 1.3 本地环境要求

| 组件         | 版本要求                        | 检查命令                    |
| ------------ | ----------------------------- | ----------------------- |
| Node.js      | 20+（验证环境 22）                 | `node -v`                |
| npm          | 与 Node 配套                     | `npm -v`                 |
| PostgreSQL   | 16（可用 Docker）                   | `docker --version`       |
| Git          | 2.30+                          | `git --version`          |
| Trae         | **桌面版**（见下文说明）             | —                        |

> **版本要求说明**：Trae 国内版文档明确指出，「导入 `AGENTS.md` / `CLAUDE.md`」功能**仅桌面版支持**。
> 若使用网页版，规则需改用第五节的 `.trae/rules/` 方案。

---

## 二、方式一：从 GitHub 克隆（推荐）

适用于新机器、无本地代码的常规迁移场景。

### 2.1 在 Trae 中克隆

1. 启动 Trae，进入首页 / 项目选择页
2. 点击 **克隆 Git 仓库**（Clone Git Repository）
3. 填写仓库地址：

   ```
   https://github.com/chuxuiyuan/campus-food-map.git
   ```

4. 选择本地存放目录（建议放在路径不含空格与中文的目录，如 `D:\code\campus-food-map`）
5. 若仓库为私有，填写 GitHub 用户名 + Personal Access Token（PAT 需勾选 `repo` 权限）

### 2.2 命令行预克隆（可选，也可作为故障兜底）

若 Trae 内置克隆失败，可先在终端克隆，再用「打开文件夹」：

```bash
git clone https://github.com/chuxuiyuan/campus-food-map.git
cd campus-food-map
git log --oneline -1     # 期望：97fb3f1（v0.5.0）或更新的提交
```

### 2.3 云端模式补充

Trae 的**云端任务**（网页版 / 桌面版云端）通过 GitHub 集成拉取项目，需要在 Trae 中授权 GitHub 账号。
云端任务无法访问你的本地数据库与 `.env`，因此：

- 云端任务仅适合**代码阅读、文档编写、方案评审**
- **涉及接口联调、数据库操作、真机调试的任务必须在本地任务中执行**

---

## 三、方式二：打开本地已有目录

适用于已有本地仓库（本文档编写时的环境即属此类）。

1. Trae → **打开文件夹** → 选择 `campus-food-map` 根目录（**包含 `AGENTS.md`、`app/`、`admin/`、`server/`、`docs/`**）
2. 不要只打开 `app/` 或 `server/` 子目录——根目录的 `AGENTS.md` 与 `.gitignore` 需要被识别为项目级配置
3. 打开后确认 Trae 识别到 Git 仓库（左下角 / 源代码管理面板应显示分支 `main`）

> **注意**：若把子目录当作项目根打开，`AGENTS.md` 不会被加载（它必须在项目根目录）。

---

## 四、启用 AGENTS.md（关键一步）

**仅把文件放进仓库是不够的**——Trae 需要显式开启导入开关，`AGENTS.md` 才会进入 AI 上下文。

### 4.1 操作步骤

1. 打开 **设置 > 规则与记忆**（部分版本为 **设置 > 规则**）
2. 找到 **导入设置** 区域
3. 打开 **「将 AGENTS.md 包含在上下文中」** 开关
4. 若使用 `CLAUDE.md` 生态，再打开 **「将 CLAUDE.md 包含在上下文中」**

### 4.2 验证是否生效

在 Trae 对话框输入：

```
请概括当前项目的技术栈、启动命令和店铺状态流转规则。
```

若 AI 能准确说出 **UniApp + NestJS + Element Plus**、**端口 3000/5173/5174**、以及
`pending → published / rejected / offline` 的状态机，说明 `AGENTS.md` 已成功加载。

> **调试提示**：修改或新建规则后，**建议开启一个全新的对话**再验证，
> 避免旧对话的上下文与新规则冲突（Trae 官方最佳实践）。

### 4.3 规则优先级

多个规则源同时存在时（官方社区给出的优先级链）：

```
用户当前输入  >  自定义智能体提示词  >  个人规则 user_rules.md  >  项目规则 project_rules.md
```

即：**你在对话中明确提出的要求优先级最高**。因此当 AI 未遵守 `AGENTS.md` 中的强约束时，
先在对话里显式复述该约束，比反复改规则文件更有效。

### 4.4 全局规则（可选）

个人偏好（如「所有回答使用中文」「生成的代码加关键逻辑中文注释」）建议放全局规则，不占用项目仓库：

| Trae 版本 | 路径 |
| --- | --- |
| 国际版（Trae IDE） | macOS/Linux `~/.trae/user_rules`；Windows `%userprofile%/.trae/user_rules` |
| 国内版（TraeWork） | macOS/Linux `~/.trae-cn/user_rules`；Windows `%userprofile%\.trae-cn\user_rules` |

---

## 五、Trae 原生项目规则（可选进阶）

当项目规则较多、需要按模块拆分时，可使用 Trae 原生的 `.trae/rules/` 目录。

### 5.1 目录约定

```
campus-food-map/
├── AGENTS.md                    # 总纲（跨工具通用，保留在仓库中）
└── .trae/
    └── rules/
        ├── project_rules.md     # 通用规范：响应格式、安全红线、提交规范
        ├── backend/             # 第 1 层：后端专属（server/）
        │   └── nestjs-rules.md
        ├── frontend/            # 第 1 层：管理后台专属（admin/）
        │   └── admin-rules.md
        └── app/                 # 第 1 层：UniApp 用户端专属（app/）
            └── uniapp-rules.md
```

- Trae 支持**任意子目录**下的 `.trae/rules/`，最多 **3 层嵌套**，递归读取
- 位于 `app/.trae/rules/` 的规则，只在对话提及或 AI 读取 `app/` 下文件时自动生效，避免互相干扰

### 5.2 规则文件的四种生效方式

在 Markdown 文件顶部的 front-matter 中声明：

| 生效方式      | front-matter                | 说明                                       |
| --------- | -------------------------- | ---------------------------------------- |
| 始终生效      | `alwaysApply: true`         | 当前项目所有对话自动携带                            |
| 指定文件生效   | `alwaysApply: false` + `globs` | 仅匹配 `globs` 的文件被读取/提及时生效，例如 `src/**/*.ts` |
| 智能生效      | `alwaysApply: false` + `description` | 由 AI 根据描述判断适用场景                      |
| 手动触发生效   | `alwaysApply: false`        | 对话中用 `#Rule` 引用才生效                    |

示例（`alwaysApply: true` 为始终生效）：

```markdown
---
alwaysApply: true
---

# 项目通用规范

- 所有回答使用中文
- 接口响应统一为 `{ code, message, data }`
- 禁止把 `127.0.0.1`、`localhost`、`41485` 作为正式接口地址
- 禁止提交 `.env` 与任何真实密钥
```

### 5.3 与 AGENTS.md 的关系（推荐做法）

**不要把同一套规则在两处各写一遍**——会出现双源维护与内容漂移。建议：

| 场景 | 做法 |
| --- | --- |
| 只需要 AI 遵守本项目规范 | **方案 A（推荐）**：只用根目录 `AGENTS.md`，开启「将 AGENTS.md 包含在上下文中」开关 |
| 需要按 `app/` `admin/` `server/` 精细控制生效范围 | **方案 B**：`.trae/rules/` 放**模块专属**补充规则（前端样式规范、后端 DTO 写法等），**总纲仍以 `AGENTS.md` 为准** |
| 使用网页版（不支持 AGENTS.md 导入） | **方案 C**：在 `.trae/rules/` 下建 `project_rules.md`，内容复制自 `AGENTS.md` 总纲章节 |

> `.trae/` 目录建议**提交到仓库**，让团队成员共享同一套规则。

### 5.4 上下文引用快捷方式

对话框输入 `#` 可唤起上下文选择器：

| 引用 | 用途 |
| --- | --- |
| `#Code` | 单个函数 / 类 |
| `#File` | 完整文件 |
| `#Folder` | 整个目录 |
| `#Workspace` | 全项目检索 |
| `#Problems` | 「问题」面板中的诊断信息 |
| `#Doc` | 个人文档集 / 外部技术文档 |
| `#Rule` | 项目级规则（优先级最高） |
| `#Past Chats` | 历史对话（需在 Beta 设置中开启） |

---

## 六、本地环境准备

克隆/打开项目后，在 Trae 的集成终端（或系统终端）中执行。

### 6.1 安装依赖

```bash
# 三个子工程各自独立安装
cd server && npm install && cd ..
cd admin  && npm install && cd ..
cd app    && npm install && cd ..
```

> 首次安装较慢属正常。Trae 内置终端与系统终端等效，`npm` 配置（如镜像源）保持一致即可。

### 6.2 启动本地数据库

```bash
docker compose up -d postgres
```

提供 `postgres:16-alpine`，默认库 `campus_food`（`docker-compose.yml` 中为本地开发示例口令，
生产环境请务必改用强密码）。

不使用 Docker 时：

```bash
docker run -d --name campus-pg \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=campus_food \
  -p 5432:5432 -v campus_pgdata:/var/lib/postgresql/data postgres:16-alpine
```

### 6.3 配置环境变量（**只填本机，切勿提交**）

```bash
# 后端
cp server/.env.example server/.env
# 编辑 server/.env，至少填写：
#   DB_PASSWORD=<本地数据库密码>
#   JWT_SECRET=<openssl rand -hex 32 生成>
#   ADMIN_PASSWORD=<你自己的管理员密码，8–64 位且含字母与数字>

# 用户端（开发环境用电脑局域网 IP，供真机调试）
cp app/.env.development.example app/.env.development
# 编辑 app/.env.development：
#   VITE_API_BASE_URL=http://<电脑局域网IP>:3000/api

# 管理后台（留空即走 Vite 代理到 http://127.0.0.1:3000）
cp admin/.env.example admin/.env
```

> ⚠️ `server/.env`、`app/.env.development`、`app/.env.local` 均已被 `.gitignore` 忽略。
> Trae 生成 Commit Message 时若误将 `.env` 加入暂存区，**必须取消暂存**——
> `AGENTS.md` 第四节（安全红线）与第五节（改动同步与提交规范）已写入该红线，但工具行为需人工复核。

---

## 七、启动三端开发服务

建议开三个终端（或 Trae 的三个终端标签页）：

```bash
# 终端 1：后端 http://localhost:3000/api
cd server
npm run migration:run      # 首次需建表（synchronize:false）：执行 TypeORM 初始迁移
# 全新本地库还需按顺序执行 server/sql/migrations/ 下的增量 SQL（v0.3 → v0.5，可重复执行）：
# 以下连接参数按 docker-compose 默认值填写；使用本机 PostgreSQL 或自定义账号时请替换
for f in sql/migrations/*.sql; do PGPASSWORD=postgres psql -h 127.0.0.1 -U postgres -d campus_food -v ON_ERROR_STOP=1 -f "$f" || break; done
npm run seed               # 可选：初始化管理员 / 分类 / 示例店铺
npm run start:dev
```

> **说明**：`server/src/database/migrations/` 仅包含 v0.2 初始表结构 `InitSchema`；
> v0.3.0 / v0.4.0 / v0.5.0 的表结构增量维护在 `server/sql/migrations/` 中（与生产 Supabase 使用同一套 SQL）。
> 全新本地数据库若只执行 `npm run migration:run`，随后 `npm run seed` 会因缺少 `source` 等新字段报错（PostgreSQL 42703），按上面循环补齐增量 SQL 即可。

```bash
# 终端 2：管理后台 http://localhost:5173
cd admin
npm run dev
```

```bash
# 终端 3：用户端 H5 http://localhost:5174
cd app
npm run dev:h5
```

### 7.1 验证

| 检查项 | 命令 / 位置 | 期望 |
| --- | --- | --- |
| 后端健康 | `curl http://localhost:3000/api/health` | `{"code":0,"message":"ok",...}` |
| 后端探活 | `curl http://localhost:3000/health` | `{"status":"ok",...}` |
| Swagger | 浏览器打开 `http://localhost:3000/api/docs` | 正常渲染（`SWAGGER_ENABLED=true` 时） |
| 管理后台 | 浏览器打开 `http://localhost:5173` | 登录页，用 `ADMIN_USERNAME` / `ADMIN_PASSWORD` 登录 |
| 用户端 H5 | 浏览器打开 `http://localhost:5174` | 首页显示 8 家已上架店铺，分类栏可横向滑动 |
| 接口联调 | 管理后台店铺列表 | 能正常拉到线上/本地数据 |

### 7.2 手机真机调试（可选）

1. 手机与电脑同一 Wi-Fi，开启 USB 调试
2. `app/.env.development` 填电脑局域网 IP（`ipconfig` / `ifconfig` 查询）
3. 手机浏览器访问 `http://<电脑IP>:3000/api/health` 应返回 JSON
4. HBuilderX 导入 `app/` 整个目录 → 运行到 Android 设备

---

## 八、迁移验收清单

逐项确认后再开始用 Trae 开发：

- [ ] Trae 中已打开项目根目录（而非 `app/` 或 `server/` 子目录）
- [ ] 源代码管理面板显示分支 `main`，无未推送提交
- [ ] 设置中「将 AGENTS.md 包含在上下文中」**已开启**
- [ ] 对话中询问技术栈 / 启动命令 / 店铺状态流转，AI 能准确复述 `AGENTS.md` 内容
- [ ] `server/`、`admin/`、`app/` 三处 `node_modules` 已安装
- [ ] `server/.env`、`app/.env.development`、`admin/.env` 已按 6.3 配置且**未被 Git 跟踪**
- [ ] PostgreSQL 已启动，`npm run migration:run` 无报错，且 `server/sql/migrations/` 下增量 SQL 已全部执行（`npm run seed` 无字段缺失报错）
- [ ] 后端 `http://localhost:3000/api/health` 返回 `code: 0`
- [ ] 管理后台 `http://localhost:5173` 可登录
- [ ] 用户端 `http://localhost:5174` 首页显示店铺列表，分类栏横向滑动正常
- [ ] 提交一次改动，确认 `git status` 中**不含** `.env` / `node_modules` / `dist` / `unpackage`

---

## 九、常见问题排查

| 现象 | 原因 | 解决 |
| --- | --- | --- |
| AI 不知道项目规范 | 未开启「将 AGENTS.md 包含在上下文中」，或文件不在项目根目录 | 回到 4.1；确认 `AGENTS.md` 位于仓库根 |
| 网页版读不到 `AGENTS.md` | 网页版不支持该导入开关 | 改用第五节方案 C：`.trae/rules/project_rules.md` |
| AI 不遵守 `AGENTS.md` 中的约束 | 旧对话上下文与新规则冲突 | 开新对话；或在对话中显式复述该约束（用户输入优先级最高） |
| 后端启动报「缺少数据库连接密码」 | `server/.env` 未填 `DB_PASSWORD` | 填写 `DB_PASSWORD`（本地可用 `postgres`） |
| `npm run migration:run` 报连接失败 | 数据库未启动 / 端口不对 | `docker compose ps` 确认；检查 `DB_PORT` |
| `npm run seed` 报字段不存在（`code 42703`） | 全新本地库只执行了 `InitSchema`，缺少 v0.3–v0.5 增量 SQL | 按顺序执行 `server/sql/migrations/` 下三个 SQL（单事务、可重复执行），再重新 `npm run seed` |
| 管理后台接口 404 / 跨域报错 | `admin/.env` 未配置，代理未生效 | `admin/.env` 留空走 Vite 代理；确认后端在 3000 端口 |
| H5 空白页 / 请求打到错误地址 | `app/.env.development` 未填或填了 localhost | 填**电脑局域网 IP**（手机访问必须如此） |
| H5 打包报 HTTPS 校验失败 | 生产构建强制校验 | 正式地址必须是 HTTPS；`app/.env.production` 已内置线上地址 |
| 误把 `.env` 提交了 | 工具自动暂存了未跟踪文件 | `git restore --staged server/.env`，并**立即确认内容未被推送到远程** |
| 依赖安装报网络错误 | npm 源问题 | 配置镜像源后重试；勿把 `.npmrc` 中的私有 token 提交 |

---

## 十、协作与提交规范

### 10.1 让 AI 生成符合规范的 Commit Message

Trae 支持在规则文件中用 `scene: git_message` 字段专门约束提交信息：

```markdown
---
scene: git_message
---

提交信息使用中文 Conventional Commits 前缀：
- feat: 新功能
- fix: 缺陷修复
- docs: 文档
- chore: 杂项
- refactor: 重构

正文用「-」列出要点，说明动机与影响。
```

配置位置：`设置 > 规则与记忆 > 规则 > 项目 > + 创建`，或直接放在 `.trae/rules/` 下任一规则文件顶部。

### 10.2 本项目提交红线（已写入 `AGENTS.md`）

- 禁止提交 `.env`、`.env.local`、真实 `DATABASE_URL`、`JWT_SECRET`、管理员密码、Supabase `service_role` key
- 禁止提交 `node_modules/`、`dist/`、`build/`、`unpackage/`、`uploads/`、`release/`
- 禁止在源码中引入 `web-view` 或把 `127.0.0.1` / `localhost` / `41485` 作为正式接口地址
- 正式环境必须 HTTPS
- 接口失败必须读取缓存或回退示例数据
- 店铺状态机与「公开接口只返回 `published`」「榜单只加 `published` 店铺」不得被绕过

### 10.3 涉及接口 / 表结构的改动

| 改动类型 | 必须同步更新 |
| --- | --- |
| 新增 / 修改接口 | `docs/api.md` |
| 新增 / 修改表结构 | `docs/database.md` + `server/sql/migrations/` 新增增量 SQL（单事务、幂等）+ `server/sql/schema.sql` |
| 版本发布 | `docs/CHANGELOG.md` + 新建 `docs/deploy-status-vX_Y_Z.md` + 同步 `README.md` 与 `AGENTS.md` 的版本号 |

---

## 十一、不使用 Trae 时的回退路径

Trae 只是编辑器与 AI 助手，**不改变项目本身的任何构建与部署流程**：

- 现有 `npm run dev:*` / `npm run build*` 命令、Railway + Cloudflare Pages 部署链路完全不受影响
- `AGENTS.md` 是跨工具通用规范，在 Cursor、Claude Code、Windsurf 等支持该规范的 IDE 中同样可用
- 即使完全不用任何 AI 工具，本文档第六~七节的环境准备与启动步骤依然适用

---

## 相关文档

| 文档 | 说明 |
| --- | --- |
| [`../AGENTS.md`](../AGENTS.md) | AI 助手规约（项目介绍 / 技术栈 / 强约束 / 安全要求） |
| [`../README.md`](../README.md) | 项目总览、环境变量、迁移说明、部署说明 |
| [`deploy.md`](./deploy.md) | H5 部署、真机调试与 HBuilderX 云打包 |
| [`deploy-free.md`](./deploy-free.md) | 免费云部署（Railway + Supabase + Cloudflare Pages） |
| [`api.md`](./api.md) | 接口清单与统一响应格式 |
| [`testing.md`](./testing.md) | 测试用例与验收清单 |

官方 Trae 文档：

- 规则（国际版）：<https://docs.trae.ai/ide/rules>
- 规则（国内版）：<https://docs.trae.cn/work_rules>
