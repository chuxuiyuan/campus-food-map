---
scene: git_message
---

提交信息使用中文 Conventional Commits 前缀：

- `feat:` 新功能
- `fix:` 缺陷修复
- `docs:` 文档
- `chore:` 杂项（依赖、配置、脚本）
- `refactor:` 重构
- `test:` 测试

正文用「-」列出要点，说明动机与影响；涉及三端、数据库迁移或文档同步时分别列出。保持标题简洁（不超过 72 字符），一次提交聚焦一件事。

示例：

```
feat: 用户端支持上传店铺并进入后台审核

- 公开接口 POST /api/shops 固定 pending、source=user，同设备 10 分钟最多 5 次
- 管理端店铺审核与列表新增来源列与来源筛选，用户提交优先展示
- 新增迁移 SQL、docs/api.md 与 docs/database.md 同步说明
```
