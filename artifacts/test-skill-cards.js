const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const work = path.join(__dirname, 'skill-test-home');
fs.rmSync(work, { recursive: true, force: true });
const home = path.join(work, 'home');
const pkg = path.join(work, 'pkg');
fs.mkdirSync(path.join(pkg, 'app', 'locale'), { recursive: true });
for (const f of ['apply.mjs', 'skill-interfaces.json', 'skills.json', 'plugins.json']) {
  fs.copyFileSync(path.join(__dirname, '..', 'CodexZH', 'app', 'locale', f), path.join(pkg, 'app', 'locale', f));
}

const cases = {
  'plain-folded': `interface:\n  display_name: Test A\n  short_description: Route Remotion tasks to the right\n    workflow\npolicy:\n  allow_implicit_invocation: false\n`,
  'plain-single': `interface:\n  display_name: Test B\n  short_description: Create a new Remotion video project\npolicy:\n  allow_implicit_invocation: false\n`,
  'quoted-folded': `interface:\n  display_name: Test C\n  short_description: 'Create a new Remotion\n    video project'\npolicy:\n  allow_implicit_invocation: false\n`,
  'block-scalar': `interface:\n  display_name: Test D\n  short_description: >-\n    Route Remotion tasks to the right\n    workflow\npolicy:\n  allow_implicit_invocation: false\n`,
  'already-zh': `interface:\n  display_name: Test E\n  short_description: '已经是中文'\npolicy:\n  allow_implicit_invocation: false\n`,
  'unknown-en': `interface:\n  display_name: Test F\n  short_description: 'Some unknown English sentence'\npolicy:\n  allow_implicit_invocation: false\n`,
};

for (const [name, text] of Object.entries(cases)) {
  const dir = path.join(home, 'skills', name, 'agents');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'openai.yaml'), text, 'utf8');
}

const env = { ...process.env, CODEX_HOME: home, CODEXZH_LOCALE_QUIET: '1' };
const apply = path.join(pkg, 'app', 'locale', 'apply.mjs');
execFileSync(process.execPath, [apply], { env, encoding: 'utf8' });
console.log('first-run done');
console.log(execFileSync(process.execPath, [apply], { env, encoding: 'utf8' }));
