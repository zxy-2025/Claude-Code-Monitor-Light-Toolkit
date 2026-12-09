# -*- coding: utf-8 -*-
"""更新 CodexZH/README.md、PROJECT_CONTEXT.md、tasks.md 的 v3 汉化事实。"""
import io, sys

def load(p):
    return io.open(p, encoding='utf-8', newline='').read()

def save(p, s):
    with io.open(p, 'w', encoding='utf-8', newline='') as f:
        f.write(s)

# ---------- README ----------
p = 'CodexZH/README.md'
s = load(p)
tree_anchor = "    \u251c\u2500\u2500 lockutil.mjs\n"
tree_add = (
    tree_anchor +
    "    \u251c\u2500\u2500 locale/\n"
    "    \u2502   \u251c\u2500\u2500 apply.mjs             \u2190 \u8bcd\u6761\u66ff\u6362\uff08\u754c\u9762 / \u6280\u80fd\u5361 / \u63d2\u4ef6\uff09\n"
    "    \u2502   \u251c\u2500\u2500 skills.json           \u2190 \u6280\u80fd\u8bf4\u660e\u8bcd\u5e93\n"
    "    \u2502   \u251c\u2500\u2500 plugins.json          \u2190 \u63d2\u4ef6\u4e0e\u8fde\u63a5\u5668\u8bcd\u5e93\n"
    "    \u2502   \u2514\u2500\u2500 skill-interfaces.json \u2190 \u6280\u80fd\u5361 short_description \u8bcd\u5e93\n"
)
if "\u251c\u2500\u2500 locale/" in s:
    print('readme tree already updated')
elif tree_anchor in s:
    s = s.replace(tree_anchor, tree_add, 1)
else:
    sys.exit('readme tree anchor not found')

SECTION = """
---

## 九、技能卡与插件汉化（v3 新增）

界面词条中文化之外，技能卡描述、插件列表和连接器说明也一并汉化了。

### 数据来源

| 界面元素 | 实际读取位置 | 词库 |
|---|---|---|
| 技能卡描述（卡片标题下面那行） | `<技能目录>/agents/openai.yaml` → `interface.short_description` | `app/locale/skill-interfaces.json` |
| 技能名称与说明 | `<技能目录>/SKILL.md` frontmatter | `app/locale/skills.json` |
| 插件 / 连接器 | 插件清单与 `plugin.json` | `app/locale/plugins.json` |

`skill-interfaces.json` 以**英文原文精确匹配**为键，与目录名、版本号无关。

> 坑：Zoom 系列插件的描述在 YAML 里是无引号的跨行普通标量，采集时必须取
> 折行后的完整句子。只取首行会得到半句键，页面会一直显示英文。

### 常用命令

```powershell
# 只看会改什么，不写盘
node "$env:LOCALAPPDATA\\CodexZH\\app\\locale\\apply.mjs" --status

# 正式写入
node "$env:LOCALAPPDATA\\CodexZH\\app\\locale\\apply.mjs"

# 导出仍未收录的英文原文，用于补词条
node "$env:LOCALAPPDATA\\CodexZH\\app\\locale\\apply.mjs" --dump-missing
```

健康状态的判定标准：`skill-cards: changed=0 ... unmatched=0`，且 `no-field`
只剩 `.system/create-statusline` 这一处正常例外（它本来就没有 `interface`）。

### 注意

- 技能列表在启动时加载进内存，**改完必须重启 Codex** 才能看到效果。
- Codex 官方同步插件时会把 `openai.yaml` 写回英文，重跑一次 `apply.mjs` 即可。
- `display_name` 与 `SKILL.md` 的 `name` 保持英文原样，否则 `/remotion-*`、
  `$skill-name` 这类调用标识会失效。
"""
if '## \u4e5d\u3001\u6280\u80fd\u5361\u4e0e\u63d2\u4ef6\u6c49\u5316' not in s:
    s = s.rstrip('\n') + '\n' + SECTION
save(p, s)
print('readme updated')

# ---------- PROJECT_CONTEXT ----------
p = 'PROJECT_CONTEXT.md'
s = load(p)
anchor = '## \u5e38\u7528\u547d\u4ee4'
facts = (
    "- 2026-12-09 \u4fee\u590d\u6280\u80fd\u9875\u6c49\u5316\uff1a\u6280\u80fd\u5361\u63cf\u8ff0\u6765\u81ea `agents/openai.yaml` \u7684 "
    "`interface.short_description`\uff0c\u8bcd\u5e93 `CodexZH/app/locale/skill-interfaces.json` \u5171 527 \u6761\u3002\n"
    "- \u4fee\u590d Zoom \u7cfb\u5217 25 \u6761\u6298\u884c\u63cf\u8ff0\u53ea\u91c7\u96c6\u9996\u884c\u5bfc\u81f4\u7684\u534a\u53e5\u952e\uff1b\u73b0\u5168\u91cf\u6821\u9a8c\u4e3a "
    "`zh=586 ascii-only=0 nofield=1 mojibake=0`\u3002\n"
    "- \u5df2\u5b89\u88c5\u5305 `C:\\Users\\56211\\CodexZH` \u5df2\u540c\u6b65\u8bcd\u5e93\u5e76\u6267\u884c "
    "`apply.mjs`\uff0c\u72b6\u6001 `skill-cards: already-zh=586 unmatched=0 no-field=1 dict=527`\u3002\n"
    "- \u72ec\u7acb\u6c49\u5316\u5305\u5347\u7ea7\u4e3a v3\uff1a"
    "`D:\\20\u65e5\u5e38\u8f85\u52a9\u5e94\u7528\\2010AI\u7c7b\\201013Codex\\CodexZH-portable\uff08\u6c49\u5316\u5305\uff09v3.zip`\u3002\n"
)
if '2026-12-09' not in s.split(anchor)[0]:
    if anchor in s:
        s = s.replace(anchor, facts + '\n' + anchor, 1)
    else:
        s = s.rstrip('\n') + '\n\n' + facts
    save(p, s)
    print('project context updated')
else:
    print('project context already has 2026-12-09 fact')

# ---------- tasks ----------
p = 'tasks.md'
s = load(p)
done = (
    "- [x] \u5b9a\u4f4d\u5e76\u4fee\u590d\u6280\u80fd\u5361\u63cf\u8ff0\u4ecd\u663e\u793a\u82f1\u6587\u7684\u95ee\u9898\uff08Zoom \u6298\u884c\u6761\u76ee\u8865\u9f50 25 \u6761\uff09\u3002\n"
    "- [x] \u91cd\u5efa\u53ef\u72ec\u7acb\u90e8\u7f72\u7684\u6c49\u5316\u5305 v3\u3002\n"
)
anchor2 = "- [ ] \u4f1a\u8bdd\u91ca\u653e\u540e\u786e\u8ba4"
if '\u6280\u80fd\u5361\u63cf\u8ff0\u4ecd\u663e\u793a\u82f1\u6587' in s:
    print('tasks already updated')
elif anchor2 in s:
    s = s.replace(anchor2, done + anchor2, 1)
    save(p, s)
    print('tasks updated')
else:
    sys.exit('tasks anchor not found')
