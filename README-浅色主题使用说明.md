# Claude Code Monitor —— 浅色主题使用说明

本目录是 Claude Code Agent Monitor 的**浅色主题维护工具箱**。
有了它，官方每发布一个新版本，你只需要双击一个文件，浅色界面就会回来。

---

## 一、这个工具箱解决什么问题

官方安装包里的前端文件在 `resources\app\client\dist`。
**每次你安装新版本，这个目录都会被官方的新文件整个覆盖**，浅色主题就没了。

本工具箱用三个办法保证浅色主题不丢：

| 办法 | 原理 | 什么时候用 |
| --- | --- | --- |
| 源码分支 + 一键重放 | 把浅色改造做成了 Git 提交，新版本拉下来后自动合并、重新上色、重新编译 | 装了新版本之后（**推荐**） |
| 本地缓存兜底 | 每次成功编译后都留一份成品，装新版本后可以秒级还原 | 想立刻变回浅色、或合并失败时 |
| 自动改色脚本 | `scripts\apply-chart-theme.cjs` 能把图表里的硬编码颜色重新替换成主题变量 | 上游改了图表文件时自动兜底 |

---

## 二、日常怎么用（只需双击）

```
浅色主题工具箱.bat          ← 菜单入口，不确定用哪个就双击这个
```

或者直接双击对应文件：

### 1-更新并恢复浅色主题.bat
**装完官方新版本后运行这个。** 它会依次完成：

1. 从 GitHub 拉取官方最新代码；
2. 把官方更新合并进浅色分支（有冲突会自动处理，图表文件用脚本重新上色）；
3. 重新格式化代码、重新生成注释；
4. 重新编译前端；
5. 把编译结果覆盖到已安装的仪表盘里，并重启应用。

全程约 1～3 分钟，中途不要关窗口。

### 2-仅恢复浅色主题.bat
**不联网、秒级完成。** 直接把缓存里那份浅色成品拷回安装目录。
适合：刚装完新版本想马上变回浅色；或者 1 号脚本编译失败了。

> 注意：这份缓存可能比官方最新版本旧一版。想跟最新版本同步，还是要用 1 号脚本。

### 3-查看版本状态.bat
显示三边的版本情况：本地浅色分支、官方最新版本、已安装应用的版本。

### 4-重建源码目录.bat
**`source` 目录被删掉或损坏时用。** 它会重新克隆官方仓库、把浅色补丁重新贴上、
重新编译并部署。补丁就在 `patches` 文件夹里，所以即使源码目录整个没了也不怕。

---

## 三、浅色主题本身怎么实现的

- `source\client\src\theme.css`：所有颜色都以 CSS 变量的形式定义，`:root` 是深色，`html.light` 是浅色。
- `source\client\tailwind.config.js`：按「角色」分别给 Tailwind 上色。同一个 `gray-100` 当文字和当背景是不同的意思，所以文字、背景、边框、描边、渐变各自一套变量。
- `source\client\src\lib\theme.ts` + `hooks\useTheme.ts`：切换逻辑，选择结果存在浏览器的 `localStorage` 里。
- `source\client\index.html`：首帧之前就跑一次，避免出现一瞬间的深色闪烁。
- 侧边栏语言选择器下面就是浅色/深色切换按钮。

界面默认就是浅色，切换后会记住你的选择。

---

## 四、Git 是什么（给完全没接触过的人）

把 Git 理解成「**给代码拍快照**」：

- **commit（提交）** = 拍一张快照，同时写一句"这次改了什么"。快照永远可以回到。
- **branch（分支）** = 快照的一条时间线。可以随时在几条时间线之间切换。
- **origin** = 官方仓库（GitHub 上的那个项目）。
- **master** = 官方原始代码，我们一个字节都没改。

### 这个工具箱本身也是一个 Git 仓库

`2039ClaudeCodeMonitor` 这个文件夹自己也是一个 Git 仓库（分支 `main`），
用来保存上面的脚本、说明文档和补丁文件。
`source/` 和 `cached-dist/` 被 `.gitignore` 排除在外：

- `source/` 有自己的历史和自己的 GitHub 远程，必须保持独立，否则没法合并官方更新；
- `cached-dist/` 是编译产物，不值得进版本库。

`source-state.txt` 记录了当前部署的是哪个主题提交，每次运行脚本都会自动刷新。

---

本工具箱里的 `source` 目录就是一个完整的 Git 仓库：

```
origin/master          fa7d302  ← 官方 v2.5.0 原版（没动过）
                         │
                         ├── de15915  feat(theme): 浅/深双主题变量 + 切换按钮
feature/light-theme    │
                         └── b46ba60  refactor(charts): 图表硬编码颜色改成主题变量
```

我们所有的改动都放在 `feature/light-theme` 分支上，**官方分支一个字节都没碰**。
所以：

- 官方更新拉下来不会弄坏我们的改动；
- 随时可以对比"官方原版"和"我们的浅色版"；
- 出问题随时可以退回到任何一个快照。

### 你可能永远用不到的三条命令

工具箱已经把它们全包起来了。真要手动用，也只要这三条（在 `source` 目录里）：

```powershell
git status                 # 看现在有什么改动
git log --oneline -5       # 看最近的快照
git checkout feature/light-theme   # 切回浅色分支
```

**重要**：如果官方发新版，`master` 分支不会自动更新，需要运行 `1-更新并恢复浅色主题.bat`，
它内部会执行 `git fetch` + `git merge`。

---

## 五、目录结构

```
2039ClaudeCodeMonitor\
├── 浅色主题工具箱.bat          菜单入口
├── 1-更新并恢复浅色主题.bat      拉新版 + 合并 + 编译 + 部署 + 重启
├── 2-仅恢复浅色主题.bat          用缓存秒级还原
├── 3-查看版本状态.bat            查看版本
├── 4-重建源码目录.bat            源码目录没了时重建
├── README-浅色主题使用说明.md     本文件
├── cached-dist\                上次成功编译的成品（离线兜底用）
├── patches\                    两个补丁文件，可移植到任何一份新克隆上
├── scripts\
│   ├── common.ps1              公共函数
│   ├── update-light-theme.ps1  更新流程
│   ├── restore-light-theme.ps1 离线还原流程
│   └── status-light-theme.ps1  状态查询
└── source\                     浅色版源码（完整 Git 仓库）
    ├── .git\
    ├── client\                 前端
    └── scripts\apply-chart-theme.cjs   图表颜色改写脚本
```

---

## 六、常见问题

**Q：官方更新会不会把浅色弄没？**
会。安装官方新版本时，安装包会覆盖 `resources\app\client\dist`，浅色就没了。
装完之后双击 `1-更新并恢复浅色主题.bat` 就回来了。

**Q：能不能让应用每次启动都自动检查并恢复？**
目前没有做自动触发，因为"自动改系统"这类操作不该在没问过你的情况下发生。
如果需要，可以在这个目录放一个开机自启项指向 `scripts\restore-light-theme.ps1`。

**Q：合并时报告有冲突怎么办？**
脚本会自动处理大部分情况：
- 图表文件（大部分冲突来源）→ 采用官方版本，再跑一遍改色脚本重新上色；
- 主题核心文件（`tailwind.config.js`、`index.css`、`main.tsx`、`index.html`、`Sidebar.tsx`、各语言 `nav.json`）→ 保留我们的版本，并在日志里提示"跳过了上游对这文件的改动"。

如果最后编译失败，已安装的应用**不会被破坏**，直接用 `2-仅恢复浅色主题.bat` 就能变回浅色。

**Q：补丁文件（patches 文件夹）是干什么的？**
那是我把两个提交导出的补丁。任何时候你重新克隆一份官方代码，只要在那个目录里执行：

```powershell
git am ..\patches\0001-*.patch
git am ..\patches\0002-*.patch
```

浅色改造就重新贴上去了。这是第三种途径，工具箱里的脚本用的是第一种（合并分支），
补丁主要是留个后手，也是最方便备份的形式（两个文件加起来不到 400 KB）。

**Q：这套改动会提交到官方仓库吗？**
不会。官方仓库（`hoangsonww/Claude-Code-Agent-Monitor`）一个字节都没碰过。

改动推到了你自己的 GitHub 账号 `zxy-2025` 下：

| 仓库 | 内容 | 地址 |
| --- | --- | --- |
| `Claude-Code-Agent-Monitor`（fork） | 浅色主题源码，分支 `feature/light-theme` | https://github.com/zxy-2025/Claude-Code-Agent-Monitor |
| `Claude-Code-Monitor-Light-Toolkit` | 本工具箱（脚本、说明、补丁） | https://github.com/zxy-2025/Claude-Code-Monitor-Light-Toolkit |

`source` 目录的远程是这样配的：

```
upstream  →  https://github.com/hoangsonww/Claude-Code-Agent-Monitor.git   (官方，用来拉更新)
origin    →  https://github.com/zxy-2025/Claude-Code-Agent-Monitor.git   (你的 fork，用来备份)
```

所以 1 号脚本每次运行时，会**从 upstream 拉官方更新合并进来，再自动把结果推送到 origin 备份**。
即使这台机器整个坏了，你的 fork 里也有完整的浅色版代码。

**换一台电脑恢复**：
1. fork 一个 `Claude-Code-Monitor-Light-Toolkit`（或直接 clone）；
2. 把 `source` 目录克隆成 <https://github.com/zxy-2025/Claude-Code-Agent-Monitor.git>，
   checkout `feature/light-theme` 分支；
3. 按 `patches` 文件夹里的说明重新贴补丁。

**Q：浅色主题会不会影响数据、接口、告警这些功能？**
不会。这次改动只涉及颜色：CSS 变量、Tailwind 配置、以及把图表里的硬编码颜色换成变量。
业务逻辑、接口调用、数据库结构一行都没动，579 个自动化测试全部通过。
