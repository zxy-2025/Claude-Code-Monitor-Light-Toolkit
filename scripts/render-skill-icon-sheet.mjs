#!/usr/bin/env node
/**
 * 生成技能图标对照表 HTML（artifacts/skill-icon-sheet.html），用于人工核对
 * 每个技能最终拿到的图标与配色。用法：node scripts/render-skill-icon-sheet.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CODEX_HOME = process.env.CODEX_HOME
  ? path.resolve(process.env.CODEX_HOME)
  : path.join(os.homedir(), '.codex');
const OUT = path.join(ROOT, 'artifacts', 'skill-icon-sheet.html');

const cards = fs.readFileSync(path.join(ROOT, 'CodexZH', 'app', 'locale', 'skill-cards.tsv'), 'utf8')
  .split(/\r?\n/)
  .filter((line) => line && !line.startsWith('#'))
  .map((line) => line.split('|'))
  .filter((parts) => parts.length >= 2);

function yamlField(text, field) {
  let inInterface = false;
  for (const line of (text || '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (/^\S/.test(line)) { inInterface = /^interface:\s*$/.test(line.trimEnd()); continue; }
    if (!inInterface) continue;
    const m = /^ {2}([A-Za-z_]+):\s*(.*)$/.exec(line);
    if (m && m[1] === field) return m[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return '';
}

function skillDir(key) {
  if (key.startsWith('skills/')) return path.join(CODEX_HOME, key);
  const m = /^plugins\/([^/]+)\/(.+)$/.exec(key);
  if (!m) return null;
  const cache = path.join(CODEX_HOME, 'plugins', 'cache');
  for (const channel of fs.existsSync(cache) ? fs.readdirSync(cache) : []) {
    const pluginDir = path.join(cache, channel, m[1]);
    if (!fs.existsSync(pluginDir)) continue;
    for (const version of fs.readdirSync(pluginDir)) {
      const dir = path.join(pluginDir, version, 'skills', m[2]);
      if (fs.existsSync(path.join(dir, 'SKILL.md'))) return dir;
    }
  }
  return null;
}

const rows = [];
for (const [key, title] of cards) {
  const dir = skillDir(key);
  if (!dir) { rows.push({ key, title, state: 'no-dir' }); continue; }
  const yamlFile = path.join(dir, 'agents', 'openai.yaml');
  const text = fs.existsSync(yamlFile) ? fs.readFileSync(yamlFile, 'utf8') : '';
  const icon = yamlField(text, 'icon_small');
  const color = yamlField(text, 'brand_color');
  const isData = icon.startsWith('data:');
  const abs = icon && !isData ? path.resolve(dir, icon) : null;
  const ok = isData || (abs && fs.existsSync(abs));
  rows.push({
    key,
    title,
    icon: isData ? `${icon.slice(0, 24)}...` : icon,
    color,
    src: ok ? (isData ? icon : `file:///${abs.replace(/\\/g, '/')}`) : null,
  });
}

const cell = (row) => `
  <div class="cell">
    ${row.src ? `<img src="${row.src}" alt="">` : '<div class="none"></div>'}
    <div class="meta"><b>${row.title}</b><span>${row.key.replace(/^(skills|plugins)\//, '')}</span></div>
    <code>${row.color || ''}</code>
  </div>`;

const html = `<!doctype html>
<meta charset="utf-8">
<title>CodexZH 技能图标对照表</title>
<style>
  body { margin: 0; padding: 28px 32px; background: #fbfbfc; color: #1c1d22;
         font: 14px/1.5 "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  p.sub { margin: 0 0 22px; color: #6b7280; font-size: 12px; }
  .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px 18px; }
  .cell { display: flex; align-items: center; gap: 12px; padding: 10px 12px;
          background: #fff; border: 1px solid #ececf1; border-radius: 12px; }
  .cell img, .cell .none { width: 32px; height: 32px; border-radius: 9px; flex: 0 0 auto; }
  .cell .none { background: #eceef3; }
  .meta { min-width: 0; flex: 1; }
  .meta b { display: block; font-size: 13px; font-weight: 600; }
  .meta span { display: block; font-size: 11px; color: #8a8f9a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  code { font-size: 10px; color: #9aa0ab; }
</style>
<h1>技能图标对照表</h1>
<p class="sub">共 ${rows.length} 项，其中缺图标 ${rows.filter((r) => !r.src).length} 项</p>
<div class="grid">${rows.map(cell).join('')}</div>
`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html, 'utf8');
console.log(`sheet: ${path.relative(ROOT, OUT)} rows=${rows.length} missing=${rows.filter((r) => !r.src).length}`);
