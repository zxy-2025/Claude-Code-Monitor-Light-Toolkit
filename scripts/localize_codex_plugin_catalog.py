"""把 Codex 桌面端「插件」商店的目录文案本地化为中文。

背景
----
Codex 桌面端「插件」页展示的数据来自本地插件市场快照，而不是服务端硬编码：

* ``%USERPROFILE%/.codex/.tmp/plugins``  官方精选市场（openai-api-curated）
* ``%USERPROFILE%/.codex/.tmp/bundled-marketplaces/openai-bundled`` 随应用内置的市场
* ``%USERPROFILE%/.codex/plugins/cache``  已安装插件的本地缓存

每个插件的清单在 ``<plugin>/.codex-plugin/plugin.json``，界面文案在 ``interface``
字段里（``displayName`` / ``shortDescription`` / ``longDescription`` / ``category``）；
市场清单 ``.agents/plugins/marketplace.json`` 与 ``api_marketplace.json`` 里的
``category`` 决定页面上的分组标题。

用法
----
    python scripts/localize_codex_plugin_catalog.py apply     # 写入中文（默认动作）
    python scripts/localize_codex_plugin_catalog.py check     # 只体检，不落盘
    python scripts/localize_codex_plugin_catalog.py restore   # 还原英文原版

首次写入前会把被改动的文件备份到 ``%USERPROFILE%/.codex/_plugin_catalog_backup``，
``restore`` 从该目录原样还原。应用刷新市场快照（``codex plugin marketplace upgrade``）
会把官方文案写回，此时重新执行 ``apply`` 即可。
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
DICTIONARY_PATH = SCRIPT_DIR / "codex_plugin_catalog_zh.json"

CODEX_HOME = Path(os.environ.get("CODEX_HOME", Path.home() / ".codex"))
BACKUP_ROOT = CODEX_HOME / "_plugin_catalog_backup"

MARKETPLACE_FILES = (".agents/plugins/marketplace.json", ".agents/plugins/api_marketplace.json")
PLUGIN_FIELDS = ("displayName", "shortDescription", "longDescription")


def marketplace_roots() -> list[Path]:
    roots = [CODEX_HOME / ".tmp" / "plugins"]
    bundled_root = CODEX_HOME / ".tmp" / "bundled-marketplaces"
    if bundled_root.is_dir():
        roots.extend(sorted(p for p in bundled_root.iterdir() if p.is_dir()))
    return [r for r in roots if r.is_dir()]


def plugin_manifest_paths() -> list[Path]:
    manifests: list[Path] = []
    for root in marketplace_roots():
        plugins_dir = root / "plugins"
        if not plugins_dir.is_dir():
            continue
        for entry in sorted(plugins_dir.iterdir()):
            manifest = entry / ".codex-plugin" / "plugin.json"
            if manifest.is_file():
                manifests.append(manifest)

    cache_root = CODEX_HOME / "plugins" / "cache"
    if cache_root.is_dir():
        for manifest in sorted(cache_root.glob("*/*/*/.codex-plugin/plugin.json")):
            manifests.append(manifest)
    return manifests


def load_dictionary() -> dict:
    with DICTIONARY_PATH.open(encoding="utf-8") as handle:
        return json.load(handle)


def backup_path(target: Path) -> Path:
    try:
        relative = target.relative_to(CODEX_HOME)
    except ValueError:
        relative = Path("external") / target
    return BACKUP_ROOT / relative


def ensure_backup(target: Path) -> Path:
    destination = backup_path(target)
    if not destination.exists():
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(target, destination)
    return destination


def plugin_id(manifest: Path) -> str:
    return manifest.parent.parent.name


def apply_to_manifest(manifest: Path, dictionary: dict, write: bool) -> list[str]:
    entry = dictionary.get("plugins", {}).get(plugin_id(manifest))
    if not entry:
        return []
    with manifest.open(encoding="utf-8") as handle:
        data = json.load(handle)
    interface = data.get("interface")
    if not isinstance(interface, dict):
        return []

    changed: list[str] = []
    for field in PLUGIN_FIELDS:
        if field in entry and interface.get(field) != entry[field]:
            interface[field] = entry[field]
            changed.append(field)
    if changed and write:
        ensure_backup(manifest)
        with manifest.open("w", encoding="utf-8") as handle:
            json.dump(data, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
    return changed


def apply_to_marketplace(root: Path, dictionary: dict, write: bool) -> list[str]:
    categories = dictionary.get("categories", {})
    changed_files: list[str] = []
    for relative in MARKETPLACE_FILES:
        path = root / relative
        if not path.is_file():
            continue
        with path.open(encoding="utf-8") as handle:
            data = json.load(handle)
        touched = False
        interface = data.get("interface")
        if isinstance(interface, dict) and interface.get("displayName") in categories:
            interface["displayName"] = categories[interface["displayName"]]
            touched = True
        for item in data.get("plugins", []):
            category = item.get("category")
            if category in categories and categories[category] != category:
                item["category"] = categories[category]
                touched = True
        if touched:
            changed_files.append(str(path))
            if write:
                ensure_backup(path)
                with path.open("w", encoding="utf-8") as handle:
                    json.dump(data, handle, ensure_ascii=False, indent=2)
                    handle.write("\n")
    return changed_files


def command_apply(dictionary: dict, write: bool) -> int:
    total_fields = 0
    touched_files = 0
    for root in marketplace_roots():
        touched_files += len(apply_to_marketplace(root, dictionary, write))
    for manifest in plugin_manifest_paths():
        changed = apply_to_manifest(manifest, dictionary, write)
        if changed:
            touched_files += 1
            total_fields += len(changed)
    verb = "已写入" if write else "检查到"
    print(f"{verb} {touched_files} 个文件、{total_fields} 个界面字段的中文内容")
    print(f"备份目录：{BACKUP_ROOT}")
    return 0


def command_check(dictionary: dict) -> int:
    missing: list[str] = []
    chinese = 0
    english = 0
    for manifest in plugin_manifest_paths():
        identifier = plugin_id(manifest)
        entry = dictionary.get("plugins", {}).get(identifier)
        with manifest.open(encoding="utf-8") as handle:
            data = json.load(handle)
        interface = data.get("interface") or {}
        for field in PLUGIN_FIELDS:
            value = interface.get(field)
            if not value:
                continue
            has_chinese = any("\u4e00" <= char <= "\u9fff" for char in value)
            if has_chinese:
                chinese += 1
            else:
                english += 1
                if entry and field in entry:
                    missing.append(f"{identifier}.{field}")
    print(f"已中文字段：{chinese}，仍为英文：{english}")
    if missing:
        print("以下字段应被中文化但尚未生效（可能是市场快照被刷新，请重新执行 apply）：")
        for item in missing:
            print(f"  - {item}")
    return 0


def command_restore() -> int:
    if not BACKUP_ROOT.is_dir():
        print("没有找到备份目录，无需还原")
        return 0
    count = 0
    for backup in sorted(BACKUP_ROOT.rglob("*")):
        if not backup.is_file():
            continue
        relative = backup.relative_to(BACKUP_ROOT)
        target = CODEX_HOME / relative
        if not target.exists():
            continue
        shutil.copy2(backup, target)
        count += 1
    print(f"已还原 {count} 个文件为英文原版（重启 Codex 后生效）")
    return 0


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Codex 插件商店文案中文化")
    parser.add_argument(
        "action",
        nargs="?",
        default="apply",
        choices=["apply", "check", "restore"],
        help="apply=写入中文（默认），check=只体检，restore=还原英文原版",
    )
    args = parser.parse_args(argv)

    if args.action == "restore":
        return command_restore()

    dictionary = load_dictionary()
    if args.action == "check":
        return command_check(dictionary)
    return command_apply(dictionary, write=True)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
