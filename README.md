# 103_Codex_Zh-CN

Codex 中文工作区。本目录当前承载 **Claude Code Agent Monitor 浅色主题** 项目的全部成果。

## 一分钟上手

双击 **`浅色主题工具箱.bat`** → 选 `1`（装完官方新版后恢复浅色）。

完整说明（7 页中文）：
**[操作说明.docx](操作说明.docx)** ｜ [操作说明.pdf](操作说明.pdf) ｜ [操作说明.md](操作说明.md)

## 目录结构

| 条目 | 是什么 | 平时要不要动 |
|---|---|---|
| `浅色主题工具箱.bat` | 菜单入口，不确定用哪个就双击它 | 偶尔双击 |
| `1-更新并恢复浅色主题.bat` | 拉官方新版 → 合并 → 重新上色 → 编译 → 部署 → 重启 → 推 GitHub 备份 | 装完新版后双击 |
| `2-仅恢复浅色主题.bat` | 不联网，用缓存的成品秒级还原 | 想立刻变浅色时双击 |
| `3-查看版本状态.bat` | 查看本地 / 官方 / 已安装三边版本与远程配置 | 想确认时双击 |
| `4-重建源码目录.bat` | 源码目录被删或损坏时重建 | 出意外时双击 |
| `scripts\` | 上面四个 .bat 的实际实现（PowerShell） | 不用动 |
| `patches\` | 两个主题提交的补丁文件，源码目录没了时靠它恢复 | 自动维护 |
| `cached-dist\` | 上次成功编译的成品，供 2 号脚本离线还原 | 自动维护 |
| `source\` | 浅色版源码，**独立 git 仓库**（分支 `feature/light-theme`） | 不用动 |
| `source-state.txt` | 当前部署的是哪个主题提交 | 自动维护 |
| `fork-url.txt` | 你的 GitHub fork 地址 | 自动维护 |
| `交付物\` | 验证截图 + 官方安装包（本地产物，不进 git） | 不用动 |
| `操作说明.md` / `.docx` / `.pdf` | 中文操作说明 | 改内容改 `.md` |
| `README-浅色主题使用说明.md` | 同一份说明的 Markdown 源（与 `操作说明.md` 同源） | 不用动 |

## 成果在四个地方

| 位置 | 内容 |
|---|---|
| **本目录** | 浅色版源码 + 维护工具箱 + 操作说明 |
| `github.com/zxy-2025/Claude-Code-Agent-Monitor` | 浅色源码备份（分支 `feature/light-theme`） |
| `github.com/zxy-2025/Claude-Code-Monitor-Light-Toolkit` | 工具箱备份（分支 `main`） |
| `102_Codex_memory\memory\warm\project\ccam_light_theme.md` | 记忆库里的项目档案（决策、验证结论、遗留） |

官方仓库 `hoangsonww/Claude-Code-Agent-Monitor` **一个字节都没改**（`master` 仍是 `fa7d302` / v2.5.0）。

## 日常只有一件事

> 装完官方新版 → 双击 `1-更新并恢复浅色主题.bat` → 等它跑完。

其余三个脚本只在特定时候用，细节见操作说明。
