import json, io
p = r'CodexZH\app\locale\skill-interfaces.json'
d = json.load(io.open(p, encoding='utf-8'))
t = d.get('interfaces', {})
print('entries', len(t))
for k in ['Route Remotion tasks to the right workflow','Create a new Remotion video project','Add Elements from Element libraries','Make compositions editable in Remotion Studio','Transcribe, display, and animate captions','Search current Remotion documentation']:
    print(repr(k), '->', t.get(k))
