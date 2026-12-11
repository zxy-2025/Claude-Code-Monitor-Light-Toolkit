# -*- coding: utf-8 -*-
import io, os, re, sys
import yaml
root = os.path.join(os.path.expanduser('~'), '.codex')
bad, eng, ok, nofield = [], [], 0, 0
cjk = re.compile(r'[\u4e00-\u9fff]')
for dirpath, dirnames, filenames in os.walk(root):
    if 'openai.yaml' in filenames and os.path.basename(dirpath).lower() == 'agents':
        p = os.path.join(dirpath, 'openai.yaml')
        with io.open(p, encoding='utf-8') as f:
            data = yaml.safe_load(f) or {}
        iface = data.get('interface') if isinstance(data, dict) else None
        if not isinstance(iface, dict):
            nofield += 1
            continue
        d = iface.get('short_description')
        if not isinstance(d, str):
            nofield += 1
            continue
        if '\ufffd' in d or '??' in d:
            bad.append((p, 'mojibake'))
        elif not cjk.search(d):
            eng.append((p, d))
        else:
            ok += 1
print('zh=%d ascii-only=%d nofield=%d mojibake=%d' % (ok, len(eng), nofield, len(bad)))
for p, d in eng[:40]:
    print('EN |', p.replace(root, '~'), '|', d[:70])
for p, d in bad[:10]:
    print('BAD |', p.replace(root, '~'))
