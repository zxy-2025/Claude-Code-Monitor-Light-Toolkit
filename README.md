# 107_Codex_kanban

Codex 生态看板专项工作区。看板源码、启动工具、补丁、构建缓存、交付文档和后续优化都集中在本目录维护。

## 当前入口

- 看板地址：`http://127.0.0.1:4820/`
- 启动或恢复：双击 `启动仪表盘.bat`
- 命令行启动：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "D:\20日常辅助应用\2010AI类\201013Codex\Codex_xm\107_Codex_kanban\scripts\start-dashboard.ps1"
```

- 当前安装版本：`2.5.0`
- 看板服务由桌面应用内置 Express 提供；关闭应用窗口会同时停止 4820 服务。

## 目录

| 条目 | 用途 |
|---|---|
| `source/` | 看板浅色版源码，独立 Git 仓库，分支 `feature/light-theme` |
| `scripts/` | 启动、更新、恢复、重建和版本检查脚本 |
| `patches/` | 源码重建所需的浅色主题补丁 |
| `cached-dist/` | 最近一次成功构建的前端产物 |
| `CodexZH/` | Codex 中文化组件源码（v5，技能卡 172 项 + 插件词库 + 172 个技能图标） |
| `artifacts/` | 浏览器截图、汉化体检报告与诊断记录 |
| `交付物/` | 验证截图和官方安装包等本地产物 |
| `操作说明.md` / `.docx` / `.pdf` | 中文使用说明 |
| `README-浅色主题使用说明.md` | 操作说明的 Markdown 源文件 |

## 日常维护

1. 应用能打开时，看板已经在运行。
2. 页面提示 `Failed to fetch` 或无法连接时，先运行 `scripts/start-dashboard.ps1`。
3. 安装官方新版本后，运行 `1-更新并恢复浅色主题.bat`。
4. 只想快速恢复已缓存的浅色版，运行 `2-仅恢复浅色主题.bat`。
5. 看板相关新增文件只写入本目录，不再向 `103_Codex_Zh-CN` 增加内容。

## Codex 汉化组件（v5）

`CodexZH/` 是可直接独立部署的 Codex 中文化包源码，覆盖界面词条、技能卡和插件。

```powershell
# 只体检，不写盘
node CodexZH\app\locale\apply.mjs --status

# 正式写入
node CodexZH\app\locale\apply.mjs

# 体检技能卡与插件词库
python scripts\check-skill-localization.py

# 复验独立 app-server 实时技能列表（先运行 probe_skills.py）
python scripts\verify-skill-cards-live.py
```

- 技能卡词库：`CodexZH/app/locale/skill-cards.tsv`，四列依次为路径键、中文标题、中文短描述、中文提示词。
- 当前覆盖 `172/172` 个可见技能，含 13 个 `bailian-*` Junction 技能和 14 个 `superpowers` 技能。
- 支持 Junction 写入、真实路径去重、缺失 `agents/openai.yaml` 自动创建，并保留图标、品牌色和 policy。
- 修复重复 `interface:` 块导致的 YAML 失效问题，兼容带 BOM 文件。
- 插件清单汉化：读取插件 `.codex-plugin/plugin.json` 的 `interface` 字段，已安装 8 个插件全部显示中文名称与说明，技术目录名保留为辅助信息。
- 一键部署：`powershell -NoProfile -ExecutionPolicy Bypass -File scripts\deploy-dashboard.ps1` 完成构建、部署和 4820 验证。
- 技能图标：CodexZH/app/locale/skill-icons.json 与 icons/ 生成 115 个统一风格 SVG，172/172 个技能卡都有有效 icon_small，23 个品牌图标保留；改动后需正常退出并重启 Codex 才会加载。
- 独立部署包：D:\20日常辅助应用\2010AI类\201013Codex\CodexZH-portable（汉化包）v5.zip（142 个条目，149,682 字节，解压后 --status 通过）。

## 迁移状态

2026-12-06 已将原 `103_Codex_Zh-CN` 的完整目录复制到本工作区，文件数 `27,764`、总大小 `629,634,046` 字节，与原目录一致。原目录保留为历史参考，不再作为新增维护入口。
