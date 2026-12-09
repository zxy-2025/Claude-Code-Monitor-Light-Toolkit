const fs = require('fs'), path = require('path'), os = require('os');
const CODEX_HOME = path.join(os.homedir(), '.codex');
const dict = require('./CodexZH/app/locale/plugins.json');
const table = dict.plugins || {};
const hasCjk = s => /[\u4e00-\u9fff]/.test(s || '');
const out = [];
const roots = [path.join(CODEX_HOME, '.tmp', 'plugins')];
const bundled = path.join(CODEX_HOME, '.tmp', 'bundled-marketplaces');
if (fs.existsSync(bundled)) for (const n of fs.readdirSync(bundled)) roots.push(path.join(bundled, n));
for (const root of roots) {
  const dir = path.join(root, 'plugins');
  if (!fs.existsSync(dir)) continue;
  for (const id of fs.readdirSync(dir)) {
    const f = path.join(dir, id, '.codex-plugin', 'plugin.json');
    if (!fs.existsSync(f)) continue;
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    const e = table[id];
    if (!e || !d.interface) continue;
    for (const k of ['displayName','shortDescription','longDescription']) {
      const c = d.interface[k];
      if (typeof c === 'string' && c && !hasCjk(c) && e[k]) out.push([f, k, c.slice(0,40)]);
    }
  }
}
console.log('pending', out.length);
for (const r of out.slice(0,8)) console.log(r[0].replace(CODEX_HOME,'~'), '|', r[1], '|', r[2]);
