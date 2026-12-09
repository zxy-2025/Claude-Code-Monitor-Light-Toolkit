# 107_Codex_kanban 当前状态

| 字段 | 值 |
|---|---|
| 项目定位 | Codex 生态看板专项优化 |
| 工作区 | `D:\20日常辅助应用\2010AI类\201013Codex\Codex_xm\107_Codex_kanban` |
| 看板地址 | `http://127.0.0.1:4820/` |
| 当前状态 | 已恢复，运行中 |
| 安装版本 | `2.5.0` |
| 源码分支 | `feature/light-theme` |
| 源码最新提交 | `7edd51e25cb41b387a145acf427ae3c6f72b0260` |
| 外层仓库远程 | `https://github.com/zxy-2025/Claude-Code-Monitor-Light-Toolkit.git` |
| 源码远程 | `origin=https://github.com/zxy-2025/Claude-Code-Agent-Monitor.git` |

## 当前事实

- 2026-12-06 检查时 4820 无监听，根页面连接失败。
- 故障原因是桌面应用未运行，不是页面代码或端口冲突。
- 通过 `scripts/start-dashboard.ps1` 启动桌面应用后，4820 恢复监听。
- 根页面返回 HTTP 200，`/api/stats` 返回 HTTP 200。
- 独立 Chrome 已加载页面，标题为 `仪表盘 · Claude Code Agent Monitor`，页面状态为 `complete`。
- 页面验收入口：`http://127.0.0.1:4820/`；截图证据：`artifacts/dashboard-4820.png`。
- 当日接口统计：37 个会话、10 个活跃会话、10 个活跃 Agent、44,536 个事件。
- 已从原 `103_Codex_Zh-CN` 完整复制看板专项文件到本目录，文件数和总字节数一致。
- 外层工具仓库和 `source/` 仓库在迁移后均为干净状态。
- Markdown 操作文档中的旧工作区路径已改为 107。
- 会话压缩包 `_external-107_Codex_kanban/2026-12-06_NOTASK_01a2493c-948fe2f7_v1.md` 已通过 DSH 轻审 `PASS_WITH_RISK`。
- 当前 Codex 会话持有旧目录工作目录句柄；已启动隐藏等待器 `rename-when-released-v2.ps1`，进程 PID `25536`，会话释放后原子改名为 `107_Codex_kanban`，结果写入 `rename-when-released-result.json`。
- 2026-12-06 完成 WorkBuddy 风格全站视觉重构：壳层、256px 侧栏、44px 导航行、15px 主标签、中文优先字体、24–32px 页面边距和统一卡片/按钮/输入框。
- 窄屏（≤767px）侧栏自动收为 68px 图标轨道，导航保留可访问名称，底部状态控件同步图标化。
- Codex 生态页通过 `data-theme-preserved="true"` 锁定原主题：明色 `surface-0=241 245 249`、`surface-1=255 255 255`、`accent=79 70 229`；暗色 `surface-0=6 6 10`、`surface-1=12 12 20`、`accent=99 102 241`。
- UI 设计提交：`a272cc96`、`ec731c9b`、`d988a6d3`、`e566cfb7`、`368e1b4f`、`48e80e6f`、`aa3e6d23`、`035ce27d`、`aaf326f6`、`3119638c`、`0e1c4e45`、`aa19d793`。
- UI 验证：`592` 个客户端测试通过，类型检查、Prettier 和生产构建通过；截图见 `artifacts/ui-workbuddy-*.png`。
- `/codex` 浏览器标题已修复为 `Codex 生态 · Claude Code Agent Monitor`，不再误显示“未找到页面”。

- 2026-12-09 修复技能页汉化：技能卡描述来自 `agents/openai.yaml` 的 `interface.short_description`，词库 `CodexZH/app/locale/skill-interfaces.json` 共 527 条。
- 修复 Zoom 系列 25 条折行描述只采集首行导致的半句键；现全量校验为 `zh=586 ascii-only=0 nofield=1 mojibake=0`。
- 已安装包 `C:\Users\56211\CodexZH` 已同步词库并执行 `apply.mjs`，状态 `skill-cards: already-zh=586 unmatched=0 no-field=1 dict=527`。
- 独立汉化包升级为 v3：`D:\20日常辅助应用\2010AI类\201013Codex\CodexZH-portable（汉化包）v3.zip`。

## 常用命令

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "D:\20日常辅助应用\2010AI类\201013Codex\Codex_xm\107_Codex_kanban\scripts\start-dashboard.ps1"
```

```powershell
Invoke-WebRequest -Uri "http://127.0.0.1:4820/" -UseBasicParsing
Invoke-WebRequest -Uri "http://127.0.0.1:4820/api/stats" -UseBasicParsing
```

## 后续待办

- 为本项目建立协作区正式项目登记与 receipt 流程。
- 更新 `.docx` / `.pdf` 操作说明中的旧路径。
- 将当前 4820 恢复流程纳入项目测试，避免只靠人工判断端口。
- 会话释放后确认目录已改名，并检查新旧路径与两个 Git 仓库。
- 继续优化各业务页的个体信息密度与 Codex 生态数据展示。
