#!/usr/bin/env python3
"""Verify live skills/list output after CodexZH skill-card localization.

Reads the JSON saved by artifacts/_diag-20261209/probe_skills.py and checks:
  - every skill card title contains CJK and does not start with "/"
  - every short description contains CJK
  - every default prompt contains CJK and keeps the "$<name>:" call token

Exit code 0 only when all checks pass.
"""
import json
import re
import sys
from pathlib import Path

CJK = re.compile(r"[\u4e00-\u9fff]")


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else (
        root / "artifacts" / "_diag-20261209" / "skills_list_raw.json"
    )
    payload = json.loads(src.read_text(encoding="utf-8"))
    groups = payload.get("result", {}).get("data", [])
    skills = [s for g in groups for s in g.get("skills", [])]

    problems = []
    for skill in skills:
        name = skill.get("name", "")
        iface = skill.get("interface") or {}
        title = iface.get("displayName") or ""
        short = iface.get("shortDescription") or ""
        prompt = iface.get("defaultPrompt") or ""
        if not CJK.search(title) or title.startswith("/"):
            problems.append(f"{name}: title not localized -> {title!r}")
        if not CJK.search(short):
            problems.append(f"{name}: short description not localized")
        if not CJK.search(prompt):
            problems.append(f"{name}: default prompt not localized")
        call = name.split(":")[-1]
        token = f"${call}:"
        if token not in prompt:
            problems.append(f"{name}: missing call token {token}")

    print(f"skills: {len(skills)}")
    print(f"problems: {len(problems)}")
    for line in problems:
        print("  " + line)
    return 0 if skills and not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
