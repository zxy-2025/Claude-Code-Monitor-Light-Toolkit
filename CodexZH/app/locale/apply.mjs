// CodexZH 汉化组件 —— 技能与插件文案中文化
//
// 背景
// CodexZH 让 Codex 走原生 react-intl 中文界面，但「技能」「插件」两页展示的
// 文案不是界面词条，而是数据：
//
//   技能：~/.codex/*/SKILL.md 的 YAML frontmatter 里的 description 字段
//   插件：~/.codex/.tmp/*/.codex-plugin/plugin.json 的 interface 字段，
//         以及 .agents/plugins/*.json 里的 category（页面分组标题）
//
// 这些文件由 Codex 官方同步/刷新，可能被写回英文，所以本组件是可重复执行的：
// 每次只把「仍是英文」的字段换成中文，不覆盖用户已经改成中文的内容。
//
// 用法
//   node apply.mjs            写入中文（默认）
//   node apply.mjs --status   只体检
//   node apply.mjs --restore  还原英文原版（从备份目录恢复）
//
// 依赖：Node.js >= 18，无第三方依赖。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = path.dirname(path.dirname(HERE));
const BACKUP_ROOT = path.join(PACKAGE_ROOT, 'backup', 'locale');
const LOG_FILE = path.join(PACKAGE_ROOT, 'locale.log');

const CODEX_HOME = process.env.CODEX_HOME
  ? path.resolve(process.env.CODEX_HOME)
  : path.join(os.homedir(), '.codex');

const hasCjk = (s) => /[\u4e00-\u9fff]/.test(s || '');

function log(...args) {
  const line = new Date().toISOString() + ' ' + args.join(' ') + '\n';
  try { fs.appendFileSync(LOG_FILE, line); } catch {}
  if (!process.env.CODEXZH_LOCALE_QUIET) console.log(line.trim());
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function backupFile(file) {
  const rel = path.relative(CODEX_HOME, file);
  const dest = path.join(BACKUP_ROOT, rel);
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(file, dest);
  }
  return dest;
}

/** 找出 frontmatter 中 description 字段覆盖的行区间 */
function descriptionRange(lines) {
  for (let i = 0; i < lines.length; i++) {
    const m = /^description\s*:\s*(.*)$/.exec(lines[i]);
    if (!m) continue;
    let end = i + 1;
    const inline = m[1].trim();
    const isBlock = inline === '' || /^[|>][-+]?\d*$/.test(inline);
    if (isBlock) {
      while (end < lines.length) {
        const l = lines[end];
        if (l.trim() === '' || /^\s+/.test(l)) end++;
        else break;
      }
      while (end > i + 1 && lines[end - 1].trim() === '') end--;
    }
    return { start: i, end, isBlock, inline };
  }
  return null;
}

function currentDescription(text) {
  const lines = text.split(/\r?\n/);
  const range = descriptionRange(lines);
  if (!range) return '';
  if (range.isBlock) {
    return lines
      .slice(range.start + 1, range.end)
      .map((l) => l.trim())
      .filter(Boolean)
      .join(' ');
  }
  let v = range.inline.trim();
  if (v.length > 1 && ((v[0] === '"' && v.endsWith('"')) || (v[0] === "'" && v.endsWith("'")))) {
    v = v.slice(1, -1);
  }
  return v;
}

function replaceDescription(text, zh) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const range = descriptionRange(lines);
  if (!range) return null;
  const block = ['description: >-'];
  for (const chunk of zh.split(/\n+/)) {
    for (const part of chunk.split('\n')) {
      block.push('  ' + part);
    }
  }
  const next = [...lines.slice(0, range.start), ...block, ...lines.slice(range.end)];
  return next.join(eol);
}

/* ------------------------------ 技能 ------------------------------ */

function skillTargets() {
  const out = [];
  const skillsRoot = path.join(CODEX_HOME, 'skills');
  if (fs.existsSync(skillsRoot)) {
    const walk = (dir, keyPrefix) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full, keyPrefix ? `${keyPrefix}/${entry.name}` : entry.name);
        } else if (entry.name === 'SKILL.md') {
          out.push({ file: full, key: `skills/${keyPrefix}` });
        }
      }
    };
    walk(skillsRoot, '');
  }

  const cacheRoot = path.join(CODEX_HOME, 'plugins', 'cache');
  if (fs.existsSync(cacheRoot)) {
    for (const channel of fs.readdirSync(cacheRoot)) {
      const channelDir = path.join(cacheRoot, channel);
      if (!fs.statSync(channelDir).isDirectory()) continue;
      for (const pluginId of fs.readdirSync(channelDir)) {
        const pluginDir = path.join(channelDir, pluginId);
        if (!fs.statSync(pluginDir).isDirectory()) continue;
        for (const version of fs.readdirSync(pluginDir)) {
          const skillsDir = path.join(pluginDir, version, 'skills');
          if (!fs.existsSync(skillsDir)) continue;
          for (const skillName of fs.readdirSync(skillsDir)) {
            const file = path.join(skillsDir, skillName, 'SKILL.md');
            if (fs.existsSync(file)) {
              out.push({ file, key: `plugins/${pluginId}/${skillName}` });
            }
          }
        }
      }
    }
  }
  return out;
}

/* ------------------- 技能卡片短描述（agents/openai.yaml） ------------------- */
//
// 技能页卡片显示的标题和描述不来自 SKILL.md，而来自每个技能目录下的
//   agents/openai.yaml -> interface.short_description
// Codex 官方同步会把它写回英文，所以这里按「原文精确匹配」替换成中文：
// 词库放在 skill-interfaces.json，键是英文原文，不依赖目录名或版本号。

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.cache', '__pycache__']);

function interfaceTargets() {
  const roots = [
    path.join(CODEX_HOME, 'skills'),
    path.join(CODEX_HOME, 'plugins', 'cache'),
    path.join(CODEX_HOME, '.tmp', 'plugins'),
    path.join(CODEX_HOME, '.tmp', 'bundled-marketplaces'),
  ];
  const seen = new Set();
  const out = [];
  const walk = (dir, depth) => {
    if (depth > 12) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        walk(full, depth + 1);
        continue;
      }
      if (entry.name !== 'openai.yaml') continue;
      if (path.basename(path.dirname(full)).toLowerCase() !== 'agents') continue;
      let real = full;
      try { real = fs.realpathSync(full); } catch {}
      const key = real.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ file: full });
    }
  };
  for (const root of roots) {
    if (fs.existsSync(root)) walk(root, 0);
  }
  return out;
}

/** 找出 interface.short_description 覆盖的行区间（兼容 | > |- >- 块状写法） */
function shortDescriptionRange(lines) {
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)short_description\s*:\s*(.*)$/.exec(lines[i]);
    if (!m) continue;
    const indent = m[1];
    const inline = m[2].trim();
    let end = i + 1;
    const isBlock = inline === '' || /^[|>][-+]?\d*$/.test(inline);
    if (isBlock) {
      while (end < lines.length) {
        const l = lines[end];
        if (l.trim() === '') { end++; continue; }
        const ind = l.length - l.trimStart().length;
        if (ind > indent.length) end++;
        else break;
      }
      while (end > i + 1 && lines[end - 1].trim() === '') end--;
    } else {
      // 单/双引号标量可能折行：继续吃掉缩进更深的续行，直到引号闭合
      const q = inline[0];
      if (q === "'" || q === '"') {
        if (!quoteClosed(inline, q)) {
          while (end < lines.length) {
            const l = lines[end];
            if (l.trim() === '') { end++; continue; }
            const ind = l.length - l.trimStart().length;
            if (ind <= indent.length) break;
            end++;
            const joined = [inline, ...lines.slice(i + 1, end).map((x) => x.trim())].join(' ');
            if (quoteClosed(joined, q)) break;
          }
          while (end > i + 1 && lines[end - 1].trim() === '') end--;
        }
      } else if (inline !== '') {
        // 无引号普通标量：缩进更深的后续行属于同一标量（YAML 折叠），
        // Zoom 等插件的 short_description 就采用这种跨行写法。
        while (end < lines.length) {
          const l = lines[end];
          if (l.trim() === '') break;
          const ind = l.length - l.trimStart().length;
          if (ind <= indent.length) break;
          end++;
        }
      }
    }
    return { start: i, end, indent, isBlock, inline };
  }
  return null;
}

function quoteClosed(text, q) {
  const t = text.trim();
  if (t.length < 2 || t[0] !== q || !t.endsWith(q)) return false;
  let n = 0;
  for (let i = t.length - 1; i >= 0 && t[i] === q; i--) n++;
  return n % 2 === 1;
}

function currentNodeValue(lines, range) {
  if (!range) return '';
  if (range.isBlock) {
    return lines
      .slice(range.start + 1, range.end)
      .map((l) => l.trim())
      .filter(Boolean)
      .join(' ');
  }
  let v = range.inline;
  if (range.end > range.start + 1) {
    v = [v, ...lines.slice(range.start + 1, range.end).map((l) => l.trim())].join(' ');
  }
  if (v.length > 1 && v[0] === "'" && v.endsWith("'")) {
    return v.slice(1, -1).replace(/''/g, "'");
  }
  if (v.length > 1 && v[0] === '"' && v.endsWith('"')) {
    return v.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return v;
}

/** 写成单引号标量；中文里出现单引号时按 YAML 规则双写 */
function yamlScalar(zh) {
  return "'" + zh.replace(/'/g, "''") + "'";
}

function applySkillInterfaces(dict, write) {
  const table = dict.interfaces || {};
  let changed = 0;
  let skipped = 0;
  let unmatched = 0;
  let noField = 0;
  const samples = [];
  for (const { file } of interfaceTargets()) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    const lines = text.split(/\r?\n/);
    const range = shortDescriptionRange(lines);
    if (!range) { noField++; continue; }
    const current = currentNodeValue(lines, range).trim();
    if (!current) { noField++; continue; }
    if (hasCjk(current)) { skipped++; continue; }
    const zh = table[current];
    if (!zh) {
      unmatched++;
      if (samples.length < 30 && !samples.includes(current)) samples.push(current);
      continue;
    }
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const next = [
      ...lines.slice(0, range.start),
      range.indent + 'short_description: ' + yamlScalar(zh),
      ...lines.slice(range.end),
    ].join(eol);
    if (write) {
      backupFile(file);
      fs.writeFileSync(file, next, 'utf8');
    }
    changed++;
  }
  return { changed, skipped, unmatched, noField, samples };
}

function applySkills(dict, write) {
  const table = dict.skills || {};
  let changed = 0;
  let skipped = 0;
  let missing = 0;
  for (const { file, key } of skillTargets()) {
    const entry = table[key];
    if (!entry || !entry.zh) { missing++; continue; }
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    const current = currentDescription(text);
    if (hasCjk(current)) { skipped++; continue; }
    const next = replaceDescription(text, entry.zh);
    if (!next) { missing++; continue; }
    if (write) {
      backupFile(file);
      fs.writeFileSync(file, next, 'utf8');
    }
    changed++;
  }
  return { changed, skipped, missing };
}

/* ------------------------------ 插件 ------------------------------ */

function pluginManifests() {
  const out = [];
  const roots = [path.join(CODEX_HOME, '.tmp', 'plugins')];
  const bundledRoot = path.join(CODEX_HOME, '.tmp', 'bundled-marketplaces');
  if (fs.existsSync(bundledRoot)) {
    for (const name of fs.readdirSync(bundledRoot)) {
      roots.push(path.join(bundledRoot, name));
    }
  }
  for (const root of roots) {
    const pluginsDir = path.join(root, 'plugins');
    if (!fs.existsSync(pluginsDir)) continue;
    for (const id of fs.readdirSync(pluginsDir)) {
      const file = path.join(pluginsDir, id, '.codex-plugin', 'plugin.json');
      if (fs.existsSync(file)) out.push({ file, id });
    }
  }
  const cacheRoot = path.join(CODEX_HOME, 'plugins', 'cache');
  if (fs.existsSync(cacheRoot)) {
    for (const channel of fs.readdirSync(cacheRoot)) {
      const channelDir = path.join(cacheRoot, channel);
      if (!fs.statSync(channelDir).isDirectory()) continue;
      for (const id of fs.readdirSync(channelDir)) {
        const pluginDir = path.join(channelDir, id);
        if (!fs.statSync(pluginDir).isDirectory()) continue;
        for (const version of fs.readdirSync(pluginDir)) {
          const file = path.join(pluginDir, version, '.codex-plugin', 'plugin.json');
          if (fs.existsSync(file)) out.push({ file, id });
        }
      }
    }
  }
  return out;
}

function marketplaceFiles() {
  const out = [];
  const roots = [path.join(CODEX_HOME, '.tmp', 'plugins')];
  const bundledRoot = path.join(CODEX_HOME, '.tmp', 'bundled-marketplaces');
  if (fs.existsSync(bundledRoot)) {
    for (const name of fs.readdirSync(bundledRoot)) {
      roots.push(path.join(bundledRoot, name));
    }
  }
  for (const root of roots) {
    const dir = path.join(root, '.agents', 'plugins');
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      if (name.endsWith('.json')) out.push(path.join(dir, name));
    }
  }
  return out;
}

function applyPlugins(dict, write) {
  const table = dict.plugins || {};
  const categories = dict.categories || {};
  const marketplaces = dict.marketplaces || {};
  let changed = 0;
  let skipped = 0;
  let missing = 0;

  for (const { file, id } of pluginManifests()) {
    const data = readJson(file);
    if (!data || !data.interface) continue;
    const entry = table[id];
    if (!entry) { missing++; continue; }
    let touched = false;
    for (const field of ['displayName', 'shortDescription', 'longDescription']) {
      if (!entry[field]) continue;
      const current = data.interface[field];
      if (typeof current !== 'string' || current === '') continue;
      if (hasCjk(current)) continue;
      if (entry[field] === current) continue;
      data.interface[field] = entry[field];
      touched = true;
    }
    if (touched && write) {
      backupFile(file);
      writeJson(file, data);
      changed++;
    } else if (touched) {
      changed++;
    } else {
      skipped++;
    }
  }

  let marketChanged = 0;
  for (const file of marketplaceFiles()) {
    const data = readJson(file);
    if (!data) continue;
    let touched = false;
    if (data.interface && typeof data.interface.displayName === 'string') {
      const mapped = marketplaces[data.interface.displayName];
      if (mapped) {
        data.interface.displayName = mapped;
        touched = true;
      }
    }
    for (const item of data.plugins || []) {
      const mapped = categories[item.category];
      if (mapped) {
        item.category = mapped;
        touched = true;
      }
    }
    if (touched && write) {
      backupFile(file);
      writeJson(file, data);
      marketChanged++;
    } else if (touched) {
      marketChanged++;
    }
  }
  return { changed, skipped, missing, marketChanged };
}

/* ------------------------------ 还原 ------------------------------ */

function restore() {
  if (!fs.existsSync(BACKUP_ROOT)) {
    log('没有备份目录，无需还原');
    return 0;
  }
  let count = 0;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { walk(full); continue; }
      const rel = path.relative(BACKUP_ROOT, full);
      const target = path.join(CODEX_HOME, rel);
      if (!fs.existsSync(target)) continue;
      fs.copyFileSync(full, target);
      count++;
    }
  };
  walk(BACKUP_ROOT);
  log(`已还原 ${count} 个文件为英文原版（重启 Codex 后生效）`);
  return count;
}

/* ------------------------------ 入口 ------------------------------ */

function main() {
  const mode = process.argv[2] || 'apply';
  if (mode === '--restore') {
    restore();
    return;
  }
  if (mode === '--dump-missing') {
    const dict0 = readJson(path.join(HERE, 'skill-interfaces.json')) || { interfaces: {} };
    const res = applySkillInterfaces(dict0, false);
    process.stdout.write(JSON.stringify(res.samples, null, 2) + '\n');
    return;
  }

  const skills = readJson(path.join(HERE, 'skills.json')) || { skills: {} };
  const plugins = readJson(path.join(HERE, 'plugins.json')) || { plugins: {}, categories: {} };
  const interfaces = readJson(path.join(HERE, 'skill-interfaces.json')) || { interfaces: {} };

  const write = mode !== '--status';
  const s = applySkills(skills, write);
  const p = applyPlugins(plugins, write);
  const si = applySkillInterfaces(interfaces, write);
  log(
    `skills: changed=${s.changed} already-zh=${s.skipped} unmatched=${s.missing} | ` +
    `plugins: changed=${p.changed} already-zh=${p.skipped} unmatched=${p.missing} ` +
    `marketplace-files=${p.marketChanged}`,
  );
  log(
    `skill-cards: changed=${si.changed} already-zh=${si.skipped} unmatched=${si.unmatched} ` +
    `no-field=${si.noField} dict=${Object.keys(interfaces.interfaces || {}).length}`,
  );
  for (const sample of si.samples) {
    log(`skill-cards: 未收录原文 -> ${sample}`);
  }
  if (mode === '--status') {
    log('status only, nothing written to disk');
  }
}

main();
