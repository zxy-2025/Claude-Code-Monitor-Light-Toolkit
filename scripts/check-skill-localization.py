"""校验技能卡与插件卡的中文本地化状态（v4）。

用法：
    python scripts/check-skill-localization.py           # 体检并写报告
    python scripts/check-skill-localization.py --quiet   # 只输出汇总

检查范围（与 CodexZH/app/locale/apply.mjs 的写入范围一致）：
    %CODEX_HOME%/skills
    %CODEX_HOME%/plugins/cache
    %CODEX_HOME%/.tmp/plugins
    %CODEX_HOME%/.tmp/bundled-marketplaces

每个技能目录（含 SKILL.md）都必须有 agents/openai.yaml，且 interface 满足：
    * display_name 为中文，不能以 "/" 开头
    * short_description 非空、为中文、无乱码
    * default_prompt 为中文，且保留 "$<调用名>:" 前缀
插件卡检查 .codex-plugin/plugin.json -> interface.shortDescription 是否为中文。

退出码：0 正常，1 存在未汉化、缺卡片或乱码条目。

说明：控制台只输出 ASCII 摘要，明细写入 UTF-8 报告文件，避免 PowerShell 代码页把中文显示成乱码。
"""

from __future__ import annotations

import json
import os
import re
import sys
from datetime import datetime
from pathlib import Path

try:
    import yaml
except ImportError:
    print("PyYAML is required: python -m pip install pyyaml")
    raise SystemExit(2)

CODEX_HOME = Path(os.environ.get("CODEX_HOME", Path.home() / ".codex"))
AGENTS_HOME = Path(os.environ.get("AGENTS_HOME", Path.home() / ".agents"))
SCRIPT_DIR = Path(__file__).resolve().parent
REPORT_PATH = SCRIPT_DIR.parent / "artifacts" / "skill-localization-report.txt"

PLUGIN_ROOTS = (
    CODEX_HOME / ".tmp" / "plugins",
    CODEX_HOME / ".tmp" / "bundled-marketplaces",
    CODEX_HOME / "plugins" / "cache",
)
SKIP_DIRS = {"node_modules", ".git", "dist", "build", ".next", ".cache", "__pycache__"}
CJK = re.compile(r"[\u4e00-\u9fff]")
MOJIBAKE = re.compile(r"[\ufffd\u951f\u00c3\u00e2\u9428\u7edb]")

# 测试夹具，不参与判定
ALLOW_NON_ZH_PLUGIN = ("plugin-eval/fixtures",)


def real_key(path: Path) -> str:
    try:
        return os.path.normcase(str(path.resolve()))
    except OSError:
        return os.path.normcase(str(path))


def iter_skill_dirs():
    """按 SKILL.md 发现技能目录，规则与 apply.mjs 的 listSkillTargets 一致。

    * %CODEX_HOME%/skills 递归查找
    * %AGENTS_HOME%/skills 递归查找（新版 Codex 的用户级技能目录）
    * %CODEX_HOME%/plugins/cache/<渠道>/<插件>/<版本>/skills/<技能>/
    * 按真实路径去重（兼容 Junction 与 latest 软链）
    """
    seen = set()
    for skills_root in (CODEX_HOME / "skills", AGENTS_HOME / "skills"):
        if not skills_root.is_dir():
            continue
        stack = [skills_root]
        while stack:
            current = stack.pop()
            try:
                entries = list(os.scandir(current))
            except OSError:
                continue
            for entry in entries:
                if entry.name in SKIP_DIRS:
                    continue
                if entry.is_dir():
                    stack.append(Path(entry.path))
                elif entry.name == "SKILL.md":
                    skill_dir = current
                    key = real_key(skill_dir)
                    if key in seen:
                        continue
                    seen.add(key)
                    yield skill_dir

    cache_root = CODEX_HOME / "plugins" / "cache"
    if cache_root.is_dir():
        for skills_dir in cache_root.glob("*/*/*/skills"):
            if not skills_dir.is_dir():
                continue
            for skill_dir in skills_dir.iterdir():
                if skill_dir.name == "SKILL.md" or not (skill_dir / "SKILL.md").is_file():
                    continue
                key = real_key(skill_dir)
                if key in seen:
                    continue
                seen.add(key)
                yield skill_dir


def iter_plugin_manifests():
    seen = set()
    for root in PLUGIN_ROOTS:
        if not root.is_dir():
            continue
        for path in root.rglob(".codex-plugin/plugin.json"):
            if any(part in SKIP_DIRS for part in path.parts):
                continue
            key = str(path).lower()
            if key in seen:
                continue
            seen.add(key)
            yield path


def rel(path: Path) -> str:
    text = str(path)
    prefix = str(CODEX_HOME) + os.sep
    return text[len(prefix):] if text.startswith(prefix) else text


def skill_call_name(skill_dir: Path) -> str:
    """读取 SKILL.md frontmatter 的 name，也就是 $调用名 的真实来源。"""
    skill_md = skill_dir / "SKILL.md"
    try:
        text = skill_md.read_text(encoding="utf-8")
    except OSError:
        return ""
    match = re.match(r"^\ufeff?---\r?\n([\s\S]*?)\r?\n---", text)
    if not match:
        return ""
    try:
        data = yaml.safe_load(match.group(1))
    except Exception:  # noqa: BLE001
        return ""
    if isinstance(data, dict):
        name = data.get("name")
        if isinstance(name, str) and name.strip():
            return name.strip()
    return ""


def check_card(skill_dir: Path, issues: list) -> bool:
    """返回该技能卡是否合格。"""
    yaml_path = skill_dir / "agents" / "openai.yaml"
    if not yaml_path.is_file():
        issues.append((rel(yaml_path), "missing card file", ""))
        return False
    try:
        data = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        issues.append((rel(yaml_path), "YAML parse error", str(exc)[:160]))
        return False
    if not isinstance(data, dict):
        issues.append((rel(yaml_path), "root is not a mapping", type(data).__name__))
        return False
    iface = data.get("interface")
    if not isinstance(iface, dict):
        issues.append((rel(yaml_path), "missing interface block", ""))
        return False

    ok = True
    title = iface.get("display_name")
    if not isinstance(title, str) or not title.strip():
        issues.append((rel(yaml_path), "display_name empty", repr(title)[:80]))
        ok = False
    else:
        if title.strip().startswith("/"):
            issues.append((rel(yaml_path), "display_name starts with /", title[:80]))
            ok = False
        if not CJK.search(title):
            issues.append((rel(yaml_path), "display_name not Chinese", title[:80]))
            ok = False
        if MOJIBAKE.search(title):
            issues.append((rel(yaml_path), "display_name mojibake", title[:80]))
            ok = False

    desc = iface.get("short_description")
    if not isinstance(desc, str) or not desc.strip():
        issues.append((rel(yaml_path), "short_description empty", repr(desc)[:80]))
        ok = False
    else:
        if not CJK.search(desc):
            issues.append((rel(yaml_path), "short_description not Chinese", desc[:80]))
            ok = False
        if MOJIBAKE.search(desc):
            issues.append((rel(yaml_path), "short_description mojibake", desc[:80]))
            ok = False

    prompt = iface.get("default_prompt")
    call_name = skill_call_name(skill_dir) or data.get("name") or skill_dir.name
    if not isinstance(prompt, str) or not prompt.strip():
        issues.append((rel(yaml_path), "default_prompt empty", repr(prompt)[:80]))
        ok = False
    else:
        if not CJK.search(prompt):
            issues.append((rel(yaml_path), "default_prompt not Chinese", prompt[:80]))
            ok = False
        if not prompt.lstrip().startswith("$" + str(call_name) + ":"):
            issues.append((rel(yaml_path), "default_prompt loses $name prefix", prompt[:80]))
            ok = False
    return ok


def main() -> int:
    quiet = "--quiet" in sys.argv
    skills = 0
    good_cards = 0
    card_issues = []
    for skill_dir in iter_skill_dirs():
        skills += 1
        if check_card(skill_dir, card_issues):
            good_cards += 1

    plugins = 0
    zh_plugins = 0
    plugin_issues = []
    for path in iter_plugin_manifests():
        name = rel(path).replace("\\", "/")
        if any(marker in name for marker in ALLOW_NON_ZH_PLUGIN):
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            plugin_issues.append((rel(path), "JSON parse error", str(exc)[:160]))
            continue
        desc = (data.get("interface") or {}).get("shortDescription") or ""
        plugins += 1
        if CJK.search(desc):
            zh_plugins += 1
        elif desc.strip():
            plugin_issues.append((rel(path), "shortDescription not Chinese", desc[:80]))

    stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    lines = [
        f"Codex 汉化体检 @ {stamp}",
        f"CODEX_HOME = {CODEX_HOME}",
        "",
        f"技能卡：{good_cards}/{skills} 合格，问题 {len(card_issues)} 条",
        f"插件卡：{zh_plugins}/{plugins} 已汉化，问题 {len(plugin_issues)} 条",
        "",
    ]
    for title, issues in (("技能卡问题", card_issues), ("插件卡问题", plugin_issues)):
        if not issues:
            continue
        lines.append(f"[{title}]")
        for item in issues:
            lines.append("  - " + " | ".join(item))
        lines.append("")

    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text("\n".join(lines), encoding="utf-8")

    print(f"skill-cards: {good_cards}/{skills} ok, issues={len(card_issues)}")
    print(f"plugins: {zh_plugins}/{plugins} zh, issues={len(plugin_issues)}")
    print(f"report: {REPORT_PATH.relative_to(REPORT_PATH.parent.parent)}")
    if not quiet:
        for item in (card_issues + plugin_issues)[:10]:
            print("  issue:", item[1], "|", item[0])
    return 1 if (card_issues or plugin_issues) else 0


if __name__ == "__main__":
    raise SystemExit(main())
