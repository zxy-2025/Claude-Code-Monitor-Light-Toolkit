# Codex 生态看板专项任务

## 当前

- [x] 定位 4820 无监听的原因。
- [x] 从 107 启动桌面应用并恢复服务。
- [x] 验证根页面、API 和浏览器渲染。
- [x] 将看板专项文件完整迁入 107。
- [x] 更新 Markdown 文档中的旧工作区路径。
- [x] 会话压缩包通过 DSH 轻审 `PASS_WITH_RISK`。
- [x] 完成 WorkBuddy 风格全站 UI 重构。
- [x] 完成桌面、移动端和深色模式视觉验收。
- [x] 验证 Codex 生态页主题颜色保持现状。
- [x] 修复 `/codex` 浏览器标签误显示“未找到页面”。
- [x] 定位并修复技能卡描述仍显示英文的问题（Zoom 折行条目补齐 25 条）。
- [x] 技能卡词库升级为 v4：`skill-cards.tsv` 覆盖 172/172 个可见技能。
- [x] 修复重复 `interface:` 块导致 YAML 失效、技能卡回落英文的问题。
- [x] 独立 app-server `skills/list` 复验：172 个技能、0 问题。
- [x] 重建可独立部署的汉化包 v4。
- [x] 插件页卡中文化：读取 `.codex-plugin/plugin.json` 的 `interface` 字段显示中文名与说明。
- [x] 汉化包插件词库补齐 `codex-app-tools`、`unified-computer-use`，79/79 中文、0 未匹配。
- [x] 新增 `scripts/deploy-dashboard.ps1`，一键构建、部署并验证 4820。
- [x] 浏览器复验插件页中文卡片、技能页 `>-` 修复与主题色保持现状。
- [x] 为 172 个技能补齐统一风格图标（115 个 SVG，23 个品牌图标保留）。
- [x] 修复 skill-icons.json 配色解析与升级覆盖策略，只动 codexzh-*.svg。
- [x] 修复 install.ps1 中 apply.mjs 路径被转义成 BEL 的问题。
- [x] 构建并验证独立部署包 v5（142 个条目，--status 通过）。
- [x] 归档 v1–v4 旧汉化包到 artifacts/archive/packages/。
- [ ] 会话释放后确认 `107_Codex_kanban` 原子改名结果。
- [ ] 建立协作区项目登记与 receipt 流程。
- [ ] 更新 Word / PDF 操作说明中的旧路径。
- [ ] 将健康检查写成可重复运行的测试。

## 后续

- [ ] 梳理 Codex 生态数据口径。
- [ ] 继续优化 Codex 生态页面信息密度。
- [ ] 评估会话、Agent、Token 与成本视图的一致性。
