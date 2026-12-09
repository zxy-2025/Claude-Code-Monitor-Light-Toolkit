const fs = require('fs');
const path = require('path');
const os = require('os');
const H = path.join(os.homedir(), '.codex');
const dict = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'CodexZH', 'app', 'locale', 'skill-interfaces.json'), 'utf8')).interfaces;
const keys = Object.keys(dict).sort((a, b) => b.length - a.length);
const hasCjk = (s) => /[\u4e00-\u9fff]/.test(s || '');
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.cache', '__pycache__']);
const roots = [path.join(H, 'skills'), path.join(H, 'plugins', 'cache'), path.join(H, '.tmp', 'plugins'), path.join(H, '.tmp', 'bundled-marketplaces')];
const seen = new Set();
const found = [];
function walk(dir, depth) {
  if (depth > 12) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(full, depth + 1); continue; }
    if (e.name !== 'openai.yaml') continue;
    if (path.basename(path.dirname(full)).toLowerCase() !== 'agents') continue;
    let real = full;
    try { real = fs.realpathSync(full); } catch {}
    if (seen.has(real.toLowerCase())) continue;
    seen.add(real.toLowerCase());
    const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
    const i = lines.findIndex((l) => /^\s*short_description\s*:/.test(l));
    if (i < 0) continue;
    const indent = lines[i].length - lines[i].trimStart().length;
    let inline = lines[i].replace(/^\s*short_description\s*:\s*/, '').trim();
    if (inline === '' || /^[|>][-+]?\d*$/.test(inline)) continue;
    let end = i + 1;
    if (/^['"]/.test(inline)) {
      while (end < lines.length && inline.length) { break; }
      continue;
    }
    while (end < lines.length) {
      const l = lines[end];
      if (l.trim() === '') break;
      if ((l.length - l.trimStart().length) <= indent) break;
      end++;
    }
    const joined = [inline, ...lines.slice(i + 1, end).map((l) => l.trim())].join(' ');
    if (hasCjk(joined)) continue;
    if (dict[joined]) continue;
    const prefix = keys.find((k) => joined.startsWith(k + ' ') || joined.startsWith(k));
    if (prefix) found.push({ file: full.replace(H, '~'), prefix, joined, zh: dict[prefix] });
  }
}
for (const r of roots) if (fs.existsSync(r)) walk(r, 0);
console.log('prefix-hits', found.length);
fs.writeFileSync(path.join(__dirname, 'zoom-prefix-hits.json'), JSON.stringify(found, null, 2), 'utf8');
for (const f of found) console.log('---', f.file, '\nKEY:', JSON.stringify(f.prefix), '\nFULL:', JSON.stringify(f.joined));
