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

- 2026-12-09 汉化升级 v4：技能卡改用 `CodexZH/app/locale/skill-cards.tsv` 单一词库，覆盖 `172/172` 个可见技能，标题、短描述、默认提示词全部中文化。
- v4 支持 Windows Junction（含 13 个 `bailian-*` 技能）、按真实路径去重、缺 `agents/openai.yaml` 自动创建，并保留 `icon_small` / `icon_large` / `brand_color` / `policy`。
- 修复旧版遗留的重复 `interface:` 块：YAML 重复键会导致整份文件被忽略，技能卡回落英文且提示词为空。`apply.mjs` 现会合并重复块、保留嵌套字段并兼容 BOM。
- 备份/还原改为 `backup/locale/index.json` 按真实绝对路径 + SHA-256 记录；`--restore` 只还原仍是汉化包写入内容的文件，用户后来改过的跳过。
- 真实环境 `node CodexZH/app/locale/apply.mjs` 已执行，`--status` 结果：`skills changed=0 already-zh=172 unmatched=0`、`plugins changed=0 already-zh=79 unmatched=0`、`skill-cards created=0 updated=0 kept=172 unmatched=0 errors=0`。
- 独立 app-server `skills/list` 复验：`skills: 172`、`problems: 0`；体检报告 `artifacts/skill-localization-report.txt` 为技能卡 `172/172 ok`、插件 `79/79 zh`、问题 0。
- 插件页卡改为读取 `.codex-plugin/plugin.json` 的 `interface.displayName` / `shortDescription` / `longDescription`：8 个已安装插件显示中文名与说明（浏览器、Chrome 浏览器、Codex 桌面工具、统一电脑操作、电脑操作、可视化），HyperFrames by HeyGen 与 Superpowers 保留品牌名，技术目录名保留为辅助信息。
- `apply.mjs` 可为缺少 `interface` 字段的插件自动补建汉化块；`plugins.json` 覆盖 79 个插件清单文件，全部中文、无未匹配项。
- 新增 `scripts/deploy-dashboard.ps1`：一次完成客户端构建、部署到 `resources\app`、安装服务端附加模块，并验证 4820 根页面与 `/api/stats` 返回 200。
- 2026-12-09 浏览器复验：`/codex` 插件页签中文卡片正常、技能页不再出现 `>-`；截图 `artifacts/codex-plugins-v4-localized.png`、`artifacts/codex-skills-v4-localized.png`。
- 独立汉化包升级为 v4：`D:\20日常辅助应用\2010AI类\201013Codex\CodexZH-portable（汉化包）v4.zip`。

- 2026-12-09 技能图标补齐：新增 CodexZH/app/locale/skill-icons.json、115 个统一风格 SVG 与 Lucide 许可；node scripts/check-skill-icons.mjs 输出 total=172 ok=172 missing=0 broken=0，CodeQL、Semgrep、Remotion 等 23 个品牌图标原样保留。
- 修复 skill-icons.json 的 theme 到 palette 解析未生效问题；升级逻辑只覆盖或改名 codexzh-*.svg 本包产物，不再触碰品牌图标。
- 修复 CodexZH/install.ps1 中 app\locale\apply.mjs 被 PowerShell 转义成 BEL（0x07）的问题，改用嵌套 Join-Path 拼路径。
- 原生技能页图标在 Codex 启动时载入；用户 23:03 的截图早于 23:24 的部署，仍显示默认方块。正常退出并重新打开 Codex 后即可加载新图标。
- 构建并验证独立部署包 v5：D:\20日常辅助应用\2010AI类\201013Codex\CodexZH-portable（汉化包）v5.zip，142 个条目、149,682 字节，解压后 apply.mjs --status 通过；v1–v4 旧包已移入 artifacts/archive/packages/。
- 定向检查全部通过：4 个 .mjs 通过 node --check；install.ps1、构建/部署/改名等 6 个 PowerShell 脚本通过语法解析；check-skill-localization.py 报告技能卡 172/172 ok、插件 79/79 zh、问题 0。

- 2026-12-10 技能图标改为预渲染 PNG（v6）：定位到两个硬约束——后端只接受 assets/ 下的相对路径（data: URL 被拒收，日志 `ignoring interface.icon_small: icon path must be under assets/`），前端又把 `assets/*.svg` 当单色掩膜渲染（mask-image + currentColor），所以 v4 的彩色 SVG 和 v4 遗留的 data URL 都显示成整块纯色方块。
- 新增 `scripts/gen-skill-icon-png.mjs`：用本机 Google Chrome 把 `icons/*.svg` 栅格化成 128x128 透明 PNG，输出 `CodexZH/app/locale/icons-png/<icon>-<颜色>.png`（当前 137 个，516,212 字节）；`apply.mjs` 部署为 `assets/codexzh-<icon>.png`，并清理本包历史的 `.svg`/改名前的 `.png`，第三方品牌图标不动。安装端不需要 Chrome。
- 部署结果：`skill-icons: added=0 updated=149 kept=0 brand=23 errors=0 total=172`；`node scripts/check-skill-icons.mjs` 输出 `total=172 ok=172 masked=0 missing=0 broken=0 bad-data=0`；独立 app-server `skills/list` 返回 172 个技能，其中 149 个为 `codexzh-*.png`、23 个保留品牌路径，不再出现 `icon path must be under assets/` 告警。
- 构建独立部署包 v6：`D:\20日常辅助应用\2010AI类\201013Codex\CodexZH-portable（汉化包）v6.zip`，279 个条目、688,197 字节；解压后含 137 个 PNG 与 115 个 SVG，`apply.mjs --status` 通过（kept=149 brand=23 errors=0）。
- Ctrl+R 无反应的原因：该快捷键绑定的是 `reloadBrowserPage`（重新加载内置浏览器页面），只在右侧浏览器标签存在时才可用；应用窗口的 `Reload Window` 菜单项只在非正式构建出现（allowWindowReload = buildFlavor !== prod），快捷键写作 Command+Control+R，Windows 上没有 Command 键。刷新技能用 Ctrl+K 命令面板执行 “Force reload skills”，或完全退出 Codex 后重开。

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
## 2026-12-11 技能图标修复（v7）

- 用户级技能实际位于 `C:\Users\56211\.agents\skills`；旧扫描器只查 `~/.codex/skills` 与插件缓存，导致 14 个技能显示英文标题和默认方块图标。
- `apply.mjs` 新增 `AGENTS_HOME` 支持，`skill-cards.tsv`、`skills.json`、`skill-icons.json` 补齐 14 个用户级技能与 2 个 Dayun 技能。
- Remotion 16 项改为按用途区分的 PNG；仅覆盖 `assets/remotion-icon.svg` 占位图，品牌图标保留。
- 实时 `skills/list` 复核：`188` 个技能，`188/188` 有独立图标路径；`check-skill-icons` 输出 `total=188 ok=188 missing=0 broken=0`。
- v7 独立包：`D:\20日常辅助应用\2010AI类\201013Codex\CodexZH-portable（汉化包）v7.zip`，`293` 个条目、`745,364` 字节、解压后 `151` 个 PNG；包内 `apply.mjs --status` 为 `kept=179 brand=9 errors=0`。
