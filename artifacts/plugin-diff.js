const fs = require('fs');
const path = require('path');
const os = require('os');
const H = path.join(os.homedir(), '.codex');
const dict = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'CodexZH', 'app', 'locale', 'plugins.json'), 'utf8')).plugins;
const hasCjk = (s) => /[\u4e00-\u9fff]/.test(s || '');

const manifests = [];
function addManifest(file, id) {
  if (!fs.existsSync(file)) return;
  manifests.push({ file, id });
}
for (const root of [path.join(H, '.tmp', 'plugins')]) {
  const dir = path.join(root, 'plugins');
  if (!fs.existsSync(dir)) continue;
  for (const id of fs.readdirSync(dir)) addManifest(path.join(dir, id, '.codex-plugin', 'plugin.json'), id);
}
const bundled = path.join(H, '.tmp', 'bundled-marketplaces');
if (fs.existsSync(bundled)) {
  for (const n of fs.readdirSync(bundled)) {
    const dir = path.join(bundled, n, 'plugins');
    if (!fs.existsSync(dir)) continue;
    for (const id of fs.readdirSync(dir)) addManifest(path.join(dir, id, '.codex-plugin', 'plugin.json'), id);
  }
}
const cache = path.join(H, 'plugins', 'cache');
if (fs.existsSync(cache)) {
  for (const chan of fs.readdirSync(cache)) {
    const cd = path.join(cache, chan);
    if (!fs.statSync(cd).isDirectory()) continue;
    for (const id of fs.readdirSync(cd)) {
      const pd = path.join(cd, id);
      if (!fs.statSync(pd).isDirectory()) continue;
      for (const v of fs.readdirSync(pd)) addManifest(path.join(pd, v, '.codex-plugin', 'plugin.json'), id);
    }
  }
}

let same = 0;
const diff = [];
for (const { file, id } of manifests) {
  const entry = dict[id];
  if (!entry) continue;
  let data;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { continue; }
  if (!data.interface) continue;
  for (const k of ['displayName', 'shortDescription', 'longDescription']) {
    const val = data.interface[k];
    if (typeof val !== 'string' || !val || hasCjk(val) || !entry[k]) continue;
    if (entry[k] === val) same++;
    else diff.push([file.replace(H, '~'), k, val.slice(0, 40), entry[k].slice(0, 40)]);
  }
}
console.log('identical', same, 'real-diff', diff.length);
for (const r of diff.slice(0, 20)) console.log(r.join(' | '));
