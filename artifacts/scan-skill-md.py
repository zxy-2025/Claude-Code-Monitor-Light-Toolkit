# -*- coding: utf-8 -*-
import io, os, re, json
roots = [os.path.join(os.path.expanduser('~'), '.codex', 'skills'),
         os.path.join(os.path.expanduser('~'), '.codex', '.tmp', 'plugins', 'plugins')]
cjk = re.compile(r'[\u4e00-\u9fff]')
bad, eng, total = [], [], 0
for root in roots:
    for dirpath, dirnames, filenames in os.walk(root):
        if 'SKILL.md' not in filenames:
            continue
        p = os.path.join(dirpath, 'SKILL.md')
        total += 1
        try:
            with io.open(p, encoding='utf-8') as f:
                head = f.read(4000)
        except Exception as e:
            bad.append((p, 'read:' + str(e)[:40]))
            continue
        m = re.search(r'^description:\s*(.*)$', head, re.M)
        if not m:
            bad.append((p, 'no description'))
            continue
        desc = m.group(1).strip().strip('"\'')
        if '\ufffd' in desc or re.search(r'[ÃÂå][\x80-\xbf]', desc):
            bad.append((p, 'mojibake'))
        elif not cjk.search(desc):
            eng.append((p, desc))
print('total=%d mojibake=%d ascii-only=%d' % (total, len(bad), len(eng)))
for p, d in bad[:15]:
    print('BAD |', p[-90:], '|', d)
for p, d in eng[:30]:
    print('EN  |', p[-90:], '|', d[:60])
