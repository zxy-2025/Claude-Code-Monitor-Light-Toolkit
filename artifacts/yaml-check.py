import io, os, sys
import yaml
root = r'C:\Users\56211\.codex'
bad = []
total = 0
for dirpath, dirnames, filenames in os.walk(root):
    if 'openai.yaml' in filenames and os.path.basename(dirpath).lower() == 'agents':
        p = os.path.join(dirpath, 'openai.yaml')
        total += 1
        try:
            with io.open(p, encoding='utf-8') as f:
                data = yaml.safe_load(f)
            if not isinstance(data, dict) or 'interface' not in data:
                bad.append((p, 'no interface'))
        except Exception as e:
            bad.append((p, str(e).splitlines()[0]))
print('total', total, 'bad', len(bad))
for p, e in bad[:20]:
    print(e, '|', p)
