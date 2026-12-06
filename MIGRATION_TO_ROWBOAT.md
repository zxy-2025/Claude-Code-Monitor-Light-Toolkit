# Codex 生态迁移到 Rowboat

## 完成状态

2026-12-06 已将“Codex 生态”正式迁移到 108 的 Rowboat Web 与 Electron 桌面端：

- Web：`http://localhost:5174/dev/codex`
- 入口：Rowboat 左侧组织导航，仅目标空间成员显示。
- 数据：108 常驻 publisher 每 60 秒采集、脱敏并按内容哈希幂等发布。
- 存储：Harbor migration 069 的独立派生快照，不进入空间事件日志。

## 107 当前角色

- 左侧栏与命令面板入口已移除。
- `/codex` 与 `/api/codex/ecosystem` 暂时保留为回滚地址，不再作为日常入口。
- 4820 不再需要常驻即可使用正式 Codex 生态页面。

## 验收

- 真实 Chrome 页面：`artifacts/codex-ecosystem-rowboat-web.png`
- 窄屏检查：`artifacts/codex-ecosystem-rowboat-web-390.png`
- 运行快照：157 技能、8 插件、7 连接器、7 记忆层、2 准则文档。
- 快照审计：无盘符绝对路径、用户名、agent key、Bearer 或环境变量值。
- 实现与运维说明：`108_Codex_AI_liaotianqun/docs/CODEX_ECOSYSTEM.md`
