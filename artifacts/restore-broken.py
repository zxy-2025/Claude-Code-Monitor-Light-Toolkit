import io, os, shutil
import yaml
codex = r'C:\Users\56211\.codex'
backup = r'C:\Users\56211\CodexZH\backup\locale'
restored = []
still = []
for dirpath, dirnames, filenames in os.walk(codex):
    if 'openai.yaml' not in filenames or os.path.basename(dirpath).lower() != 'agents':
        continue
    p = os.path.join(dirpath, 'openai.yaml')
    try:
        with io.open(p, encoding='utf-8') as f:
            yaml.safe_load(f)
    except Exception as e:
        rel = os.path.relpath(p, codex)
        src = os.path.join(backup, rel)
        if os.path.exists(src):
            with io.open(src, encoding='utf-8') as f:
                yaml.safe_load(f)
            shutil.copyfile(src, p)
            restored.append(rel)
        else:
            still.append((rel, str(e).splitlines()[0]))
print('restored', len(restored))
for r in restored[:5]:
    print(' ', r)
print('no-backup', len(still))
for r, e in still[:5]:
    print(' ', r, '|', e)
