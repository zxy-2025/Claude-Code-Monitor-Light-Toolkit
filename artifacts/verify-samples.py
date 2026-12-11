# -*- coding: utf-8 -*-
import io, os, yaml
root = os.path.join(os.path.expanduser('~'), '.codex')
targets = [
    ('remotion-best-practices', r'skills\remotion-best-practices\agents\openai.yaml', '为 Remotion'),
    ('zoom meeting android', r'.tmp\plugins\plugins\zoom\skills\meeting-sdk-android\agents\openai.yaml', 'Zoom 会议'),
    ('zoom contact-center web', r'.tmp\plugins\plugins\zoom\skills\contact-center\web\agents\openai.yaml', 'Zoom 联络中心'),
]
for name, rel, expect in targets:
    p = os.path.join(root, rel)
    if not os.path.exists(p):
        print(name, '| MISSING FILE', rel)
        continue
    with io.open(p, encoding='utf-8') as f:
        d = yaml.safe_load(f)
    iface = d.get('interface') or {}
    desc = iface.get('short_description') or ''
    print(name, '| ok' if expect in desc else '| MISMATCH', '| name=', d.get('name'), '| display_name=', iface.get('display_name'))
    print('   ', desc[:130])
