# CodexZH —— Codex 原生汉化（可迁移部署包）

> 让 Codex 桌面端**启动即中文**，原生 react-intl 词条，不注入、不改界面、不闪屏。
> 整个文件夹拷到任意 Windows 电脑，双击 `install.cmd` 即可部署。

---

## 一、这是什么

Codex 的界面语言由 Statsig 实验层 `72216192` 决定：

```json
{ "enable_i18n": true, "locale_source": "IDE" }
```

拿到 `enable_i18n=true` 后，Codex **自己**决定使用中文。所以本方案不注入任何东西，
只是让 Codex 在启动早期就能拿到这份配置。

很多机器无法直连 `ab.chatgpt.com`（DNS 被污染），导致 Statsig 初始化要等 30 秒超时，
界面只能退回英文。本方案用 Chromium 的 `--host-resolver-rules` 把该域名指向本机的
mock Statsig 服务，几毫秒内返回正确配置：

```
--host-resolver-rules="MAP ab.chatgpt.com 127.0.0.1"
--ignore-certificate-errors-spki-list=<SPKI 白名单>
```

> 参数值必须带引号：`ApplicationActivationManager` 按空格切分参数，
> 不加引号会被截断成 `MAP`，映射静默失效。

---

## 二、快速部署（换电脑后）

### 前置条件

| 项 | 要求 |
|---|---|
| 操作系统 | Windows 10 / 11（需 MSIX 应用支持） |
| Node.js | **>= 18**，装好后 `node -v` 能输出版本 |
| Codex | 已安装 Microsoft Store 版 / MSIX 版（包名 `OpenAI.Codex`） |
| 权限 | **不需要管理员**，全部写入当前用户目录 |

### 部署步骤

1. 把整个 `CodexZH-portable` 文件夹拷到目标电脑（U 盘、网盘、共享文件夹都行）。
2. 双击 **`install.cmd`**。
3. 等待提示 `Mock Statsig service is healthy`。
4. 完成。

安装程序会自动完成：

- 环境自检（Node.js / Codex 包 / 443 端口占用）
- 复制程序到 `%LOCALAPPDATA%\CodexZH`
- **依据随包私钥重新计算 SPKI 白名单**（保证证书与密钥匹配）
- 注册开机自启（注册表 Run 项 + 启动文件夹，双保险）
- 创建桌面 / 开始菜单 `Codex 中文` 快捷方式
- 启动整套栈并做健康检查

### 常用参数

```powershell
# 指定安装目录（默认 %LOCALAPPDATA%\CodexZH）
install.cmd -InstallDir "D:\Tools\CodexZH"

# 不注册开机自启
install.cmd -NoAutoStart

# 不创建快捷方式
install.cmd -NoShortcuts

# 卸载（清进程、清自启、删快捷方式、删安装目录）
uninstall.cmd
# 或
powershell -File .\install.ps1 -Uninstall
```

### 部署后怎么用

| 入口 | 行为 |
|---|---|
| 任务栏 / 开始菜单 / MSIX 图标 | 无参数启动 → 被 guard 接管，约 3.5 秒后变成中文 |
| 桌面 / 开始菜单 `Codex 中文` 快捷方式 | 直接带参启动，**启动即中文**，无等待 |
| 开机自启 | 静默拉起整套栈（mock + guard），无黑框 |

---

## 三、架构

```
                 ┌──────────────────────────────────────────┐
 登录自启 ──────▶│ startup.mjs（监督者，唯一持锁）           │
 (Run 项 + 启动   │   ├─ daemon.mjs ──▶ server.mjs (443/9444) │
  文件夹)        │   │      └─ mock Statsig：enable_i18n=true  │
                 │   └─ CodexZH-Guard.mjs                    │
                 │        └─ CodexZH-Watch.ps1（进程监视）    │
                 └──────────────────────────────────────────┘
                                    │
 任务栏 / MSIX 图标（无法带参数）────▶ Guard 检测到无参启动
                                    └─ 结束旧实例 → 带参重启（中文）
```

### 组件

| 文件 | 作用 |
|---|---|
| `app/mock/server.mjs` | 本地 mock Statsig，443(HTTPS)/9444(HTTP)，返回 `has_updates/time/layer_configs` |
| `app/mock/daemon.mjs` | 守护 server，崩溃自动重启；单实例选主；孤儿 server 复用 |
| `app/mock/startup.mjs` | 统一监督者：拉起 daemon + guard，每 5 秒自检自愈 |
| `app/CodexZH-Guard.mjs` | 监听 Codex 主进程；发现无参启动即接管重启为带参实例 |
| `app/CodexZH-Watch.ps1` | 常驻进程监视器，把主进程列表写入 `watcher.out` |
| `app/Launch-CodexZH.ps1` | 带参启动器（ApplicationActivationManager 激活 + SPKI 白名单） |
| `app/Open-CodexZH.ps1` | 桌面/开始菜单入口：已在运行则聚焦，否则带参启动 |
| `app/lockutil.mjs` | 原子目录锁（多入口并发时唯一选主） |
| `app/mock/spki.mjs` | 计算 SPKI 白名单（安装时自动调用） |

---

## 四、实测时延（任务栏冷启动）

| 阶段 | 耗时 |
|---|---|
| 用户点击 → Guard 检测到无参实例 | ~0.9 s |
| 结束旧实例 | ~0.5 s |
| 带参重启完成（中文实例就绪） | ~2.0 s |
| **合计** | **~3.5 s** |

Codex 自身还要几秒才渲染出界面，因此英文骨架窗口实际只有 1 秒左右。
带参启动（桌面/开始菜单快捷方式）没有这段等待，**启动即中文**。

---

## 五、自愈能力

- **双向守护**：`startup.mjs` 负责拉起 guard，guard 发现 supervisor 消失会把
  startup 拉回来；任一组件挂掉都能自动恢复。
- **孤儿复用**：server / watcher 被设计为脱离控制台运行，父进程死亡后仍存活；
  新实例通过 PID 文件识别并接管，避免端口争抢与重复进程。
- **原子锁**：三个锁都用 `mkdir` 目录锁（文件锁存在"创建后写入"的竞态，
  会导致两个实例同时持锁），并发触发 6 次也只有 1 个实例真正工作，
  其余 10 秒内自行退出。
- **watcher 兜底**：监视器结果写入 `watcher.out`，Guard 轮询文件；
  文件 5 秒无更新即判定监视器死亡并重启。
- **多实例隔离**：每套实例的锁、日志、watcher 清理范围都限定在自己的安装目录内，
  可与其它副本共存而互不干扰。

---

## 六、排障

```powershell
# 状态：看有哪些 CodexZH 进程在跑
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -like '*CodexZH*' } |
  Select-Object ProcessId, CommandLine

# 端口 443 是否被 mock 占用
netstat -ano | Select-String 'LISTENING' | Select-String ':443 '

# 手动重新拉起
explorer.exe "$env:LOCALAPPDATA\CodexZH\CodexZH-Start.vbs"
```

### 日志位置

| 文件 | 内容 |
|---|---|
| `%LOCALAPPDATA%\CodexZH\mock\startup.log` | 监督者 |
| `%LOCALAPPDATA%\CodexZH\guard.log` | 接管记录 |
| `%LOCALAPPDATA%\CodexZH\mock\daemon.log` | mock 服务 |
| `%LOCALAPPDATA%\CodexZH\mock\mock-statsig.log` | 实际请求 |
| `%LOCALAPPDATA%\CodexZH\watcher.out` | 当前主进程列表 |

### 常见问题

**界面仍是英文**
1. 确认 mock 在跑：`netstat -ano | Select-String ':443 '`
2. 确认 SPKI 与证书匹配：`node %LOCALAPPDATA%\CodexZH\mock\spki.mjs %LOCALAPPDATA%\CodexZH\mock\key.pem`
3. 重新安装：`install.cmd`（会重算 SPKI 并重启整套栈）

**443 端口被占用**
安装程序会检测并告警。关掉占用程序后重新 `install.cmd`。
（第二套实例 coexist 时，daemon 会正确等待而非争抢。）

**Codex 启动慢**
本方案本身会让首屏更快（省掉 30 秒 Statsig 超时）。
若仍慢，检查是否有其它代理软件在劫持 `ab.chatgpt.com`。

---

## 七、注意事项（都是踩过的坑）

- **`.ps1` 必须存为 UTF-8 with BOM**：Windows PowerShell 5.1 按 ANSI 代码页
  读取无 BOM 的 UTF-8 脚本，含中文注释时会解析异常，脚本静默失效
  （这曾导致监视器完全不工作）。安装包内的脚本已带 BOM。

- **不能用 `new URL(import.meta.url).pathname` 解析路径**：它会把中文路径
  转成百分号编码（`%E6%B5%8B...`），导致目录解析错误、程序在含中文的
  路径下完全无法启动。必须用 `fileURLToPath(import.meta.url)`。
  安装包内已全部修复 —— 这是迁移到中文路径时最致命的一个坑。

- **不要用 hosts 劫持**：本方案无管理员权限，且 hosts 全局生效会污染其他程序。

- **不要用 `detached:true` 启动 PowerShell**：DETACHED_PROCESS 下
  `powershell.exe` 会立即以退出码 0 结束，监控随即失效。

- **watcher 清理必须限定在本安装目录**：早期版本用通配符扫描
  `*CodexZH-Watch.ps1*`，会把其它安装副本的 watcher 一并杀掉；
  且扫描命令自身的命令行里含该路径，会把自己匹配上并自杀。
  现已在 Node 侧按精确路径过滤。

- **AUMID 缓存**：`mock\aumid.txt` 缓存了 MSIX 的 AUMID（省掉 1 秒的
  `Get-AppxPackage`）；若 Codex 升级导致 AUMID 变化，激活失败会自动
  刷新缓存并重试一次。

---

## 八、目录结构

```
CodexZH-portable/
├── install.cmd            ← 双击安装
├── uninstall.cmd          ← 双击卸载
├── install.ps1            ← 安装/卸载主脚本
├── README.md              ← 本文件
└── app/                   ← 程序文件（路径无关，可直接拷走）
    ├── CodexZH-Guard.mjs
    ├── CodexZH-Watch.ps1
    ├── Launch-CodexZH.ps1
    ├── Open-CodexZH.ps1
    ├── CodexZH-Start.vbs
    ├── CodexZH-Start.cmd
    ├── Codex 中文.cmd
    ├── lockutil.mjs
    ├── locale/
    │   ├── apply.mjs             ← 词条替换（界面 / 技能卡 / 插件）
    │   ├── skills.json           ← 技能说明词库
    │   ├── plugins.json          ← 插件与连接器词库
    │   ├── skill-cards.tsv       ← 技能卡标题 / 短描述 / 提示词词库
    │   ├── skill-icons.json      ← 技能卡图标与配色词表
    │   └── icons/                ← 技能图标 svg（含 Lucide 许可）
    └── mock/
        ├── server.mjs
        ├── daemon.mjs
        ├── startup.mjs
        ├── health.mjs
        ├── spki.mjs
        ├── cert.pem      ← 自签证书（CN=ab.chatgpt.com，有效期至 2036）
        ├── key.pem       ← 对应私钥
        └── spki.txt      ← 白名单（安装时自动重算）
```

---

## 九、技能卡与插件汉化（v5）

界面词条中文化之外，技能卡标题、短描述、默认提示词、插件列表和连接器说明
也一并汉化。v5 覆盖当前可见的全部 `172` 个技能，包括 13 个 `bailian-*`
Junction 技能和 14 个 `superpowers` 技能。

### 数据来源

| 界面元素 | 实际读取位置 | 词库 |
|---|---|---|
| 技能卡标题 / 短描述 / 默认提示词 | `<技能目录>/agents/openai.yaml` → `interface.*` | `app/locale/skill-cards.tsv` |
| 技能名称与说明 | `<技能目录>/SKILL.md` frontmatter | `app/locale/skills.json` |
| 插件 / 连接器 | 插件清单与 `plugin.json` | `app/locale/plugins.json` |

`skill-cards.tsv` 每行四段，用 `|` 分隔：

```
技能路径键|中文标题|中文短描述|中文默认提示词
```

路径键与 `skills/list` 一致（`skills/<目录>` 或 `plugins/<插件>/<技能>`）。
提示词由 `apply.mjs` 自动补上 `$调用名: ` 前缀，调用名取 `SKILL.md` 的
`name` 最后一段（例如 `superpowers:brainstorming` 用 `$brainstorming:`）。

### 技能图标（v5）

Codex 的技能卡只认 `agents/openai.yaml` 里的 `icon_small`，缺这个字段的卡片
会统一退回成同一个默认方块。技能本身不自带图标，所以汉化包按技能用途补一套
统一风格的图标：

| 界面元素 | 实际读取位置 | 词库 / 产物 |
|---|---|---|
| 技能卡图标 | `<技能目录>/agents/openai.yaml` → `interface.icon_small` | `<技能目录>/assets/codexzh-<icon>.svg` |
| 技能卡配色 | 同上 → `interface.brand_color` | `app/locale/skill-icons.json` 的 `palette` |

- 字形来自 `lucide-react`（ISC 许可，见 `icons/LICENSE-lucide.txt`），统一排成
  32×32 圆角方块 + 白色线条，颜色按分类注入。
- `skill-icons.json` 里 `skills` 是显式映射，`rules` 只给将来新装的技能兜底；
  改完跑 `node scripts/gen-skill-icons.mjs` 重新生成 svg。
- 只有 `codexzh-*.svg` 这种本包产物会被覆盖或改名；CodeQL、Semgrep、Remotion
  等第三方品牌图标一律原样保留。

### 写入与还原策略

- 技能目录按真实路径去重，Windows Junction（如 `~/.codex/skills/bailian-*`）
  直接写真实目标目录，不穿越 `CODEX_HOME`。
- 缺失的 `agents/openai.yaml` 自动创建；已有文件只替换仍是英文、或标题以
  `/` 开头的字段，`icon_small`、`icon_large`、`brand_color`、`policy` 原样保留。
- 旧版工具可能写出重复的 `interface:` 顶层块，YAML 会整份判为无效。v5 会
  合并重复块并保留嵌套字段，同时兼容带 BOM 的文件。
- 备份在 `backup/locale/index.json`，按**真实绝对路径 + SHA-256** 记录。
  `--restore` 只还原仍是汉化包写入内容的文件；用户后来改过的文件会跳过。

### 常用命令

```powershell
# 只看会改什么，不写盘
node "$env:LOCALAPPDATA\CodexZH\app\locale\apply.mjs" --status

# 正式写入
node "$env:LOCALAPPDATA\CodexZH\app\locale\apply.mjs"

# 导出仍未收录的英文原文，用于补词条
node "$env:LOCALAPPDATA\CodexZH\app\locale\apply.mjs" --dump-missing
```

健康状态的判定标准：

```
skills:      changed=0 already-zh=172 unmatched=0
plugins:     changed=0 already-zh=79  unmatched=0
skill-cards: created=0 updated=0 kept=172 unmatched=0 errors=0 total=172 dict=172
skill-icons: updated=0 kept=149 brand=23 errors=0 total=172 distinct=119
```

### 注意

- 技能列表在启动时加载进内存，**改完必须重启 Codex** 才能看到效果。
- Codex 官方同步插件时会把 `openai.yaml` 写回英文，重跑一次 `apply.mjs` 即可。
- 标题可以中文化；调用标识保留在 `SKILL.md` 的 `name` 和提示词的
  `$技能名:` 中，不要改动 `name` 字段。

---

## 十、更新记录

| 版本 | 内容 |
|---|---|
| v5 | 技能图标覆盖 172/172（115 个新 SVG，23 个品牌图标保留），修复配色解析与升级覆盖策略、`install.ps1` 路径转义；独立部署包 142 个条目 |
| v4.1 | 补全 172 个技能卡图标（149 个新增、23 个品牌图标保留），按用途分 15 类配色；修复安装脚本定位 `apply.mjs` 的路径转义错误 |
| v4 | 技能卡标题 / 短描述 / 默认提示词中文化，插件与连接器词条中文化，独立部署包 |
---

## 十一、v7 变更（2026-12-11）

- 修复用户级技能目录漏扫：新增 `%AGENTS_HOME%\skills`（默认 `~/.agents/skills`）扫描，14 个用户级技能不再回退英文标题与默认方块图标。
- 这 14 个技能补齐中文标题、简介、默认提示词和独立 PNG 图标；`skill-cards.tsv` 同时补充 `legacy-*` 历史副本与 2 个 Dayun 技能。
- Remotion 16 个技能不再共用 `remotion-icon.svg` 深色占位图，按电影、字幕、元素、预览、渲染等用途区分图标。
- 仅覆盖明确的 `assets/remotion-icon.svg` 占位图，CodeQL、Semgrep、Playwright 等第三方品牌图标继续保留。
- 校验结果：技能卡 `188/188`、插件 `79/79`、图标 `total=188 ok=188 missing=0 broken=0`、独立包 `293` 个条目、`151` 个 PNG。
