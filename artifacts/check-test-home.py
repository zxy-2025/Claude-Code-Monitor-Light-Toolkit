import io, os, sys
import yaml
root = os.path.join('artifacts', 'skill-test-home', 'home', 'skills')
expect = {
  'plain-folded': '为 Remotion 任务分派合适的制作流程',
  'plain-single': '创建新的 Remotion 视频项目',
  'quoted-folded': '创建新的 Remotion 视频项目',
  'block-scalar': '为 Remotion 任务分派合适的制作流程',
  'already-zh': '已经是中文',
}
ok = True
for name in sorted(os.listdir(root)):
    p = os.path.join(root, name, 'agents', 'openai.yaml')
    with io.open(p, encoding='utf-8') as f:
        data = yaml.safe_load(f)
    v = data['interface']['short_description']
    want = expect.get(name)
    flag = 'OK' if (want is None or v == want) else 'MISMATCH'
    if flag != 'OK':
        ok = False
    print(flag, name, '=>', v)
    if 'policy' not in data:
        print('  MISSING policy block'); ok = False
print('ALL PASS' if ok else 'FAILED')
