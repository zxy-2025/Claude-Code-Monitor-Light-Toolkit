#!/usr/bin/env node
/**
 * 体检 Codex 技能卡图标：统计缺失、失效（yaml 指向不存在的文件）与重复。
 *
 * 用法：node scripts/check-skill-icons.mjs [--json]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CODEX_HOME = process.env.CODEX_HOME
  ? path.resolve(process.env.CODEX_HOME)
  : path.join(os.homedir(), '.codex');

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.cache', '__pycache__']);

function collect() {
  const out = [];
  const seen = new Set();
  const push = (dir, key) => {
    let real = path.resolve(dir);
    try { real = fs.realpathSync(dir); } catch {}
    const id = real.toLowerCase();
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ dir, key });
  };
  const walk = (dir, prefix) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      let isDir = entry.isDirectory();
      if (!isDir && entry.isSymbolicLink()) {
        try { isDir = fs.statSync(full).isDirectory(); } catch { isDir = false; }
      }
      if (isDir) {
        if (SKIP.has(entry.name)) continue;
        walk(full, prefix ? `${prefix}/${entry.name}` : entry.name);
      } else if (entry.name === 'SKILL.md') {
        push(dir, `skills/${prefix}`);
      }
    }
  };
  const skillsRoot = path.join(CODEX_HOME, 'skills');
  if (fs.existsSync(skillsRoot)) walk(skillsRoot, '');
  const cacheRoot = path.join(CODEX_HOME, 'plugins', 'cache');
  if (fs.existsSync(cacheRoot)) {
    for (const channel of fs.readdirSync(cacheRoot)) {
      const channelDir = path.join(cacheRoot, channel);
      try { if (!fs.statSync(channelDir).isDirectory()) continue; } catch { continue; }
      for (const pluginId of fs.readdirSync(channelDir)) {
        const pluginDir = path.join(channelDir, pluginId);
        try { if (!fs.statSync(pluginDir).isDirectory()) continue; } catch { continue; }
        for (const version of fs.readdirSync(pluginDir)) {
          const skillsDir = path.join(pluginDir, version, 'skills');
          if (!fs.existsSync(skillsDir)) continue;
          for (const name of fs.readdirSync(skillsDir)) {
            const dir = path.join(skillsDir, name);
            if (fs.existsSync(path.join(dir, 'SKILL.md'))) push(dir, `plugins/${pluginId}/${name}`);
          }
        }
      }
    }
  }
  return out;
}

function iconField(text, field) {
  const lines = (text || '').split(/\r?\n/);
  let inInterface = false;
  for (const line of lines) {
    if (line.trim() === '') continue;
    if (/^\S/.test(line)) {
      inInterface = /^interface:\s*$/.test(line.trimEnd());
      continue;
    }
    if (!inInterface) continue;
    const m = /^ {2}([A-Za-z_]+):\s*(.*)$/.exec(line);
    if (!m) continue;
    if (m[1] !== field) continue;
    const raw = m[2].trim().replace(/^['"]|['"]$/g, '');
    if (raw && raw !== '{}' && raw !== '~' && raw !== 'null') return raw;
  }
  return null;
}

const rows = [];
for (const target of collect()) {
  const yaml = path.join(target.dir, 'agents', 'openai.yaml');
  if (!fs.existsSync(yaml)) {
    rows.push({ key: target.key, icon: null, state: 'no-yaml' });
    continue;
  }
  const text = fs.readFileSync(yaml, 'utf8');
  const icon = iconField(text, 'icon_small');
  if (!icon) {
    rows.push({ key: target.key, icon: null, state: 'missing' });
    continue;
  }
  const abs = path.resolve(target.dir, icon);
  rows.push({ key: target.key, icon, state: fs.existsSync(abs) ? 'ok' : 'broken' });
}

const count = (state) => rows.filter((r) => r.state === state).length;
const icons = new Map();
for (const row of rows) {
  if (!row.icon) continue;
  icons.set(row.icon, (icons.get(row.icon) || 0) + 1);
}
const duplicates = [...icons.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]);

if (process.argv.includes('--json')) {
  process.stdout.write(JSON.stringify({ rows, duplicates }, null, 2) + '\n');
} else {
  console.log(`total=${rows.length} ok=${count('ok')} missing=${count('missing')} broken=${count('broken')} no-yaml=${count('no-yaml')}`);
  console.log(`distinct-icons=${icons.size}`);
  for (const row of rows.filter((r) => r.state === 'missing' || r.state === 'broken')) {
    console.log(`${row.state}: ${row.key} -> ${row.icon || '(none)'}`);
  }
  for (const [icon, n] of duplicates.slice(0, 12)) console.log(`shared-icon (${n}): ${icon}`);
}
