// CodexZH 汉化组件 —— 技能与插件文案中文化（v4）
//
// 背景
// CodexZH 让 Codex 走原生 react-intl 中文界面，但「技能」「插件」两页展示的
// 文案不是界面词条，而是数据：
//
//   技能卡：<技能目录>/agents/openai.yaml 的 interface 字段
//           （display_name / short_description / default_prompt）
//   插件卡：~/.codex/.tmp/*/.codex-plugin/plugin.json 的 interface 字段，
//           以及 .agents/plugins/*.json 里的 category（页面分组标题）
//
// v4 起技能卡以 app/locale/skill-cards.tsv 为唯一词库：
//   技能路径键|中文标题|中文短描述|中文默认提示词
// 缺失的 agents/openai.yaml 会被创建；已有的只补/改 interface 里仍是英文或
// 以 "/" 开头的字段，图标、品牌色、policy 等其它内容原样保留。
//
// 用法
//   node apply.mjs            写入中文（默认）
//   node apply.mjs --status   只体检，不落盘
//   node apply.mjs --restore  还原英文原版（按真实路径哈希备份恢复）
//   node apply.mjs --dump-missing  导出词库缺项
//
// 依赖：Node.js >= 18，无第三方依赖。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = path.dirname(path.dirname(HERE));
const BACKUP_ROOT = path.join(PACKAGE_ROOT, 'backup', 'locale');
const BACKUP_INDEX = path.join(BACKUP_ROOT, 'index.json');
const LOG_FILE = path.join(PACKAGE_ROOT, 'locale.log');

const CODEX_HOME = process.env.CODEX_HOME
  ? path.resolve(process.env.CODEX_HOME)
  : path.join(os.homedir(), '.codex');

// 新版 Codex 把用户级技能放在 ~/.agents/skills，与 ~/.codex/skills 并存，
// 原生「技能」页会两处一起列出。少扫这一层，卡片就一直是英文标题加默认图标。
const AGENTS_HOME = process.env.AGENTS_HOME
  ? path.resolve(process.env.AGENTS_HOME)
  : path.join(os.homedir(), '.agents');

const SKIP_WALK_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.cache', '__pycache__']);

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

function sha256(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/* --------------------------- 备份（按真实路径） --------------------------- */
//
// 旧版按 path.relative(CODEX_HOME, file) 存备份，遇到 ~/.codex/skills 下的
// Junction（指向 ~/.bailian/skills）会算出 ../ 逃逸路径。v4 改为：
//   backup/locale/index.json  记录目标真实绝对路径、原哈希、写入后哈希
//   backup/locale/files/*     存原始内容副本
// 还原时只有「当前内容仍等于写入后哈希」才恢复，避免覆盖用户后来的修改。

function loadIndex() {
  const data = readJson(BACKUP_INDEX);
  if (data && data.files && typeof data.files === 'object') return data;
  return { version: 1, files: {} };
}

function saveIndex(index) {
  fs.mkdirSync(path.dirname(BACKUP_INDEX), { recursive: true });
  fs.writeFileSync(BACKUP_INDEX, JSON.stringify(index, null, 2) + '\n', 'utf8');
}

function realTarget(file) {
  try { return fs.realpathSync(file); } catch {}
  try { return path.join(fs.realpathSync(path.dirname(file)), path.basename(file)); } catch {}
  return path.resolve(file);
}

function safeName(name) {
  const cleaned = String(name).replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 60);
  return cleaned || 'file';
}

function backupFile(file) {
  const abs = realTarget(file);
  const raw = fs.readFileSync(file);
  const sha = sha256(raw);
  const index = loadIndex();
  if (!index.files[abs]) {
    const dest = path.join(BACKUP_ROOT, 'files', `${sha.slice(0, 16)}-${safeName(path.basename(file))}`);
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, raw);
    }
    index.files[abs] = {
      existed: true,
      originalSha: sha,
      backup: path.relative(PACKAGE_ROOT, dest),
      appliedSha: null,
    };
    saveIndex(index);
  }
  return abs;
}

function recordCreated(file) {
  const abs = realTarget(file);
  const index = loadIndex();
  if (!index.files[abs]) {
    index.files[abs] = {
      existed: false,
      originalSha: null,
      backup: null,
      appliedSha: sha256(fs.readFileSync(file)),
    };
    saveIndex(index);
  }
}

function markApplied(file) {
  const abs = realTarget(file);
  const index = loadIndex();
  const rec = index.files[abs];
  if (!rec) return;
  rec.appliedSha = sha256(fs.readFileSync(file));
  saveIndex(index);
}

function writeWithBackup(file, text) {
  const existed = fs.existsSync(file);
  if (existed) backupFile(file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
  if (existed) markApplied(file); else recordCreated(file);
}

function writeJsonWithBackup(file, data) {
  const existed = fs.existsSync(file);
  if (existed) backupFile(file);
  writeJson(file, data);
  if (existed) markApplied(file); else recordCreated(file);
}

/* ------------------------------ SKILL.md ------------------------------ */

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

function yamlInline(value) {
  const oneLine = String(value || '').replace(/\s+/g, ' ').trim();
  return '"' + oneLine.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

function replaceDescription(text, zh) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const range = descriptionRange(lines);
  if (!range) return null;
  // Keep SKILL.md descriptions on one quoted line: the dashboard reads the
  // raw value after "description:" and would otherwise show a bare ">-".
  const block = ['description: ' + yamlInline(zh)];
  const next = [...lines.slice(0, range.start), ...block, ...lines.slice(range.end)];
  return next.join(eol);
}

/* --------------------------- 技能目录发现 --------------------------- */

/**
 * 返回所有包含 SKILL.md 的技能目录。
 * 支持 Windows Junction（例如 ~/.codex/skills/bailian-* -> ~/.bailian/skills/*），
 * 并按真实路径去重（缓存里的 latest 通常是指向版本目录的 Junction）。
 */
function listSkillTargets() {
  const out = [];
  const seen = new Set();
  const push = (file, key) => {
    const dir = path.dirname(file);
    let real = path.resolve(dir);
    try { real = fs.realpathSync(dir); } catch {}
    const id = real.toLowerCase();
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ file, dir, key });
  };

  const walk = (dir, keyPrefix, keyRoot = 'skills') => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      let isDir = entry.isDirectory();
      if (!isDir && entry.isSymbolicLink()) {
        try { isDir = fs.statSync(full).isDirectory(); } catch { isDir = false; }
      }
      if (isDir) {
        if (SKIP_WALK_DIRS.has(entry.name)) continue;
        walk(full, keyPrefix ? `${keyPrefix}/${entry.name}` : entry.name, keyRoot);
      } else if (entry.name === 'SKILL.md') {
        push(full, `${keyRoot}/${keyPrefix}`);
      }
    }
  };

  const skillsRoot = path.join(CODEX_HOME, 'skills');
  if (fs.existsSync(skillsRoot)) walk(skillsRoot, '');

  // 键前缀固定用 agents/：~/.codex/skills 下存在 legacy-* 之类的同名副本，
  // 用目录名直接拼 skills/ 会撞键，也会让卡片词库对不上真实技能。
  const agentsRoot = path.join(AGENTS_HOME, 'skills');
  if (fs.existsSync(agentsRoot)) walk(agentsRoot, '', 'agents');

  const cacheRoot = path.join(CODEX_HOME, 'plugins', 'cache');
  if (fs.existsSync(cacheRoot)) {
    for (const channel of fs.readdirSync(cacheRoot)) {
      const channelDir = path.join(cacheRoot, channel);
      let channelIsDir = false;
      try { channelIsDir = fs.statSync(channelDir).isDirectory(); } catch {}
      if (!channelIsDir) continue;
      for (const pluginId of fs.readdirSync(channelDir)) {
        const pluginDir = path.join(channelDir, pluginId);
        let pluginIsDir = false;
        try { pluginIsDir = fs.statSync(pluginDir).isDirectory(); } catch {}
        if (!pluginIsDir) continue;
        for (const version of fs.readdirSync(pluginDir)) {
          const skillsDir = path.join(pluginDir, version, 'skills');
          if (!fs.existsSync(skillsDir)) continue;
          let skillNames = [];
          try { skillNames = fs.readdirSync(skillsDir); } catch { continue; }
          for (const skillName of skillNames) {
            const file = path.join(skillsDir, skillName, 'SKILL.md');
            if (fs.existsSync(file)) push(file, `plugins/${pluginId}/${skillName}`);
          }
        }
      }
    }
  }

  return out;
}

function readSkillName(file, dir) {
  try {
    const text = fs.readFileSync(file, 'utf8').slice(0, 4000);
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
    if (fm) {
      const m = /^name:\s*['"]?([^'"\r\n]+?)['"]?\s*$/m.exec(fm[1]);
      if (m && m[1].trim()) return m[1].trim();
    }
  } catch {}
  return path.basename(dir);
}

/* ------------------------- 技能卡片词库（TSV） ------------------------- */

function loadCards() {
  const file = path.join(HERE, 'skill-cards.tsv');
  const map = new Map();
  const malformed = [];
  if (!fs.existsSync(file)) return { map, malformed };
  const text = fs.readFileSync(file, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = rawLine.split('|');
    if (parts.length < 4) { malformed.push(rawLine); continue; }
    const key = parts[0].trim();
    const title = parts[1].trim();
    const desc = parts[2].trim();
    const prompt = parts.slice(3).join('|').trim();
    if (!key || !title) { malformed.push(rawLine); continue; }
    map.set(key, { title, desc, prompt });
  }
  return { map, malformed };
}

/* --------------------- agents/openai.yaml 行级补丁 --------------------- */

function quoteClosed(text, q) {
  const t = text.trim();
  if (t.length < 2 || t[0] !== q || !t.endsWith(q)) return false;
  let n = 0;
  for (let i = t.length - 1; i >= 0 && t[i] === q; i--) n++;
  return n % 2 === 1;
}

function findTopBlockFrom(lines, key, from) {
  const re = new RegExp(`^${key}\\s*:\\s*(.*)$`);
  for (let i = from; i < lines.length; i++) {
    const m = re.exec(lines[i]);
    if (!m) continue;
    let end = i + 1;
    while (end < lines.length) {
      const l = lines[end];
      if (l.trim() === '') { end++; continue; }
      if (/^\s/.test(l)) { end++; continue; }
      break;
    }
    while (end > i + 1 && lines[end - 1].trim() === '') end--;
    return { start: i, end, inline: (m[1] || '').trim() };
  }
  return null;
}

function findTopBlock(lines, key) {
  return findTopBlockFrom(lines, key, 0);
}

/**
 * 合并重复的顶层块（旧版工具可能把 `interface:` 追加了两次，YAML 解析会
 * 直接判为重复键，整份文件被忽略）。保留第一块，把后出现块里第一块没有的
 * 字段补进去，然后删掉重复块。
 */
function parseBlockFields(lines, block) {
  const fields = [];
  let cur = null;
  for (let i = block.start + 1; i < block.end; i++) {
    const m = /^(\s+)([A-Za-z0-9_-]+)\s*:(.*)$/.exec(lines[i]);
    if (m && m[1].length === 2) {
      cur = { name: m[2], lines: [lines[i]] };
      fields.push(cur);
    } else if (cur && /^\s+/.test(lines[i])) {
      cur.lines.push(lines[i]);
    }
  }
  return fields;
}

/**
 * 把重复的 `interface:` 顶层块规范成一块：字段按首次出现优先合并，嵌套行
 * （policy 等多行结构）整段保留，其余块删除。只有一块且写法正常时不改动。
 */
function normalizeInterfaceBlocks(lines) {
  const starts = [];
  for (let i = 0; i < lines.length; i++) if (/^interface\s*:/.test(lines[i])) starts.push(i);
  if (!starts.length) return { lines, changed: false };
  const blocks = starts.map((s) => findTopBlockFrom(lines, 'interface', s)).filter(Boolean);
  if (!blocks.length) return { lines, changed: false };
  if (blocks.length === 1 && (blocks[0].inline === '' || blocks[0].inline === '{}')) {
    return { lines, changed: false };
  }

  const merged = new Map();
  for (const block of blocks) {
    for (const field of parseBlockFields(lines, block)) {
      if (!merged.has(field.name)) merged.set(field.name, field.lines);
    }
  }

  const remove = new Set();
  for (const block of blocks) for (let i = block.start; i < block.end; i++) remove.add(i);
  const out = [];
  let inserted = false;
  for (let i = 0; i < lines.length; i++) {
    if (remove.has(i)) {
      if (!inserted) {
        out.push('interface:');
        for (const fieldLines of merged.values()) out.push(...fieldLines);
        inserted = true;
      }
      continue;
    }
    out.push(lines[i]);
  }
  return { lines: out, changed: true };
}

function findField(lines, block, field) {
  const re = new RegExp(`^(\\s+)${field}\\s*:\\s*(.*)$`);
  for (let i = block.start + 1; i < block.end; i++) {
    const m = re.exec(lines[i]);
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
    } else if (inline[0] === "'" || inline[0] === '"') {
      const q = inline[0];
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
      while (end < lines.length) {
        const l = lines[end];
        if (l.trim() === '') break;
        const ind = l.length - l.trimStart().length;
        if (ind <= indent.length) break;
        end++;
      }
    }
    return { start: i, end, indent, inline, isBlock };
  }
  return null;
}

function nodeValue(lines, range) {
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

function yamlScalar(value) {
  return "'" + String(value).replace(/'/g, "''") + "'";
}

function shouldUpdate(field, current) {
  if (!current) return true;
  if (field === 'display_name') {
    if (current.startsWith('/')) return true;
    if (!hasCjk(current)) return true;
    return false;
  }
  if (!hasCjk(current)) return true;
  if (field === 'default_prompt' && !current.startsWith('$')) return true;
  return false;
}

/**
 * 在 YAML 文本里补/改 interface 的指定字段，保留其它键（icon、policy 等）。
 * 返回 { text, changed }；未变化时返回原文本，避免无意义的落盘。
 */
function patchInterface(text, desired) {
  const bom = text.charCodeAt(0) === 0xfeff ? '\uFEFF' : '';
  const raw = bom ? text.slice(1) : text;
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const hadTrailing = raw === '' ? false : /\r?\n$/.test(raw);
  let lines = raw === '' ? [] : raw.split(/\r?\n/);
  if (hadTrailing && lines.length) lines.pop();
  let changed = false;

  const merged = normalizeInterfaceBlocks(lines);
  if (merged.changed) {
    lines = merged.lines;
    changed = true;
  }

  let block = findTopBlock(lines, 'interface');
  if (!block) {
    lines.push('interface:');
    for (const [field, value] of desired) {
      lines.push('  ' + field + ': ' + yamlScalar(value));
    }
    return { text: bom + lines.join(eol) + eol, changed: true };
  }
  if (block.inline !== '' && block.inline !== '{}') {
    lines[block.start] = 'interface:';
    block = findTopBlock(lines, 'interface');
  } else if (block.inline === '{}') {
    lines[block.start] = 'interface:';
    block = findTopBlock(lines, 'interface');
  }

  for (const [field, value] of desired) {
    block = findTopBlock(lines, 'interface');
    const range = findField(lines, block, field);
    if (range) {
      const current = nodeValue(lines, range).trim();
      if (!shouldUpdate(field, current)) continue;
      lines = [
        ...lines.slice(0, range.start),
        range.indent + field + ': ' + yamlScalar(value),
        ...lines.slice(range.end),
      ];
      changed = true;
    } else {
      lines.splice(block.end, 0, '  ' + field + ': ' + yamlScalar(value));
      changed = true;
    }
  }

  if (!changed) return { text, changed: false };
  return { text: bom + lines.join(eol) + eol, changed: true };
}

function applySkillCards(cards, write) {
  const stats = { created: 0, updated: 0, kept: 0, unmatched: 0, errors: 0, total: 0 };
  const samples = [];
  for (const target of listSkillTargets()) {
    stats.total++;
    const entry = cards.get(target.key);
    if (!entry) {
      stats.unmatched++;
      if (samples.length < 30 && !samples.includes(target.key)) samples.push(target.key);
      continue;
    }
    const yamlFile = path.join(target.dir, 'agents', 'openai.yaml');
    let before = null;
    try {
      if (fs.existsSync(yamlFile)) before = fs.readFileSync(yamlFile, 'utf8');
    } catch {
      stats.errors++;
      continue;
    }
    const name = readSkillName(target.file, target.dir);
    const title = (entry.title || name).replace(/^\/+/, '').trim() || name;
    const desc = entry.desc || title;
    const prompt = `$${name}: ${entry.prompt || desc}`;
    const desired = [
      ['display_name', title],
      ['short_description', desc],
      ['default_prompt', prompt],
    ];
    let result;
    try {
      result = patchInterface(before ?? '', desired);
    } catch {
      stats.errors++;
      continue;
    }
    if (!result.changed) { stats.kept++; continue; }
    if (before === null) stats.created++; else stats.updated++;
    if (write) {
      try { writeWithBackup(yamlFile, result.text); } catch { stats.errors++; }
    }
  }
  return { ...stats, samples };
}

/* --------------------------- SKILL.md 写入 --------------------------- */

function applySkills(dict, write, cards) {
  const table = dict.skills || {};
  let changed = 0;
  let skipped = 0;
  let missing = 0;
  const samples = [];
  for (const { file, key } of listSkillTargets()) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    const current = currentDescription(text);
    const range = descriptionRange(text.split(/\r?\n/));
    if (hasCjk(current)) {
      // Already Chinese: normalize legacy folded blocks (">-" / "|") first.
      if (range && range.isBlock) {
        const next = replaceDescription(text, current);
        if (next) {
          if (write) writeWithBackup(file, next);
          changed++;
          continue;
        }
      }
      skipped++;
      continue;
    }
    const entry = table[key];
    const fallback = cards && cards.get(key) ? cards.get(key).desc : '';
    const zh = (entry && entry.zh) || (hasCjk(fallback) ? fallback : '');
    if (!zh) {
      missing++;
      if (samples.length < 20) samples.push(key);
      continue;
    }
    const next = replaceDescription(text, zh);
    if (!next) { missing++; continue; }
    if (write) writeWithBackup(file, next);
    changed++;
  }
  return { changed, skipped, missing, samples };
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
    if (!data) continue;
    const entry = table[id];
    if (!entry) { missing++; continue; }
    const fields = ['displayName', 'shortDescription', 'longDescription'].filter((f) => entry[f]);
    if (fields.length === 0) { skipped++; continue; }
    // Bundled plugins such as codex-app-tools ship without an interface block.
    // Creating one lets the pack carry a Chinese name and description there too.
    let ui = data.interface && typeof data.interface === 'object' ? data.interface : null;
    let touched = false;
    for (const field of fields) {
      const current = ui ? ui[field] : undefined;
      if (typeof current === 'string' && current !== '') {
        if (hasCjk(current)) continue;
        if (entry[field] === current) continue;
      }
      if (!ui) ui = {};
      ui[field] = entry[field];
      touched = true;
    }
    if (touched) {
      data.interface = ui;
      if (write) writeJsonWithBackup(file, data);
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
    if (touched) {
      if (write) writeJsonWithBackup(file, data);
      marketChanged++;
    }
  }
  return { changed, skipped, missing, marketChanged };
}

/* ---------------------------- 技能图标 ---------------------------- */
//
// Codex 原生「技能」页的卡片图标来自 <技能目录>/agents/openai.yaml 的
// interface.icon_small / icon_large（相对技能目录解析）。缺这两个字段时，
// 页面会统一回退成同一个橙紫色方块，看不出技能之间的差别。
//
// v4.1：skill-icons.json 是唯一图标词表（按路径键显式指定 + 正则规则兜底），
// icons/*.svg 是图标原文件，icons-png/*.png 是预渲染好的成品图标。安装时把
// PNG 复制进技能目录 assets/codexzh-<name>.png，已有品牌图标一律保留。

const ICON_PNG_DIR = path.join(HERE, 'icons-png');

// 两条硬约束决定了技能图标只能用 PNG：
//   1. 后端只认 assets/ 下的相对路径，data: URL 会被拒绝并回落到默认图标
//      （日志：ignoring interface.icon_small: icon path must be under assets/）；
//   2. 前端把「assets/*.svg」当单色掩膜（mask-image + currentColor）渲染，
//      彩色圆角底会被压成一整块纯色方块。
// .png 同时绕开这两点：后端照样接受，前端走 <img> 彩色分支。PNG 由
// scripts/gen-skill-icon-png.mjs 预渲染后随包分发，安装端不需要 Chrome。
const LEGACY_DATA_PREFIX = 'data:image/svg+xml;base64,';
const LEGACY_MARKER = 'data-codexzh="skill"';

/** v4 旧版把图标写成 data: URL，识别出来以便升级时覆盖 */
function isLegacyOwnData(value) {
  if (typeof value !== 'string' || !value.startsWith(LEGACY_DATA_PREFIX)) return false;
  try {
    const svg = Buffer.from(value.slice(LEGACY_DATA_PREFIX.length), 'base64').toString('utf8');
    return svg.includes(LEGACY_MARKER);
  } catch {
    return false;
  }
}

function loadIconRegistry() {
  const data = readJson(path.join(HERE, 'skill-icons.json'));
  if (!data || typeof data !== 'object') return { rules: [], skills: {}, defaultIcon: 'sparkles' };
  return data;
}

/** 读取 yaml 中 interface 块的关键字段（简读，不引入 YAML 依赖） */
function readInterfaceFields(text) {
  const lines = (text || '').split(/\r?\n/);
  const block = findTopBlock(lines, 'interface');
  if (!block) return {};
  const out = {};
  for (const field of [
    'display_name',
    'short_description',
    'icon_small',
    'icon_large',
    'brand_color',
    'default_prompt',
  ]) {
    const range = findField(lines, block, field);
    if (range) out[field] = nodeValue(lines, range).trim();
  }
  return out;
}

function resolveSkillIcon(reg, key) {
  let hit = reg.skills && reg.skills[key] ? reg.skills[key] : null;
  if (!hit && Array.isArray(reg.rules)) {
    for (const rule of reg.rules) {
      let re;
      try {
        re = new RegExp(rule.match);
      } catch {
        continue;
      }
      if (re.test(key)) {
        hit = rule;
        break;
      }
    }
  }
  const icon = (hit && hit.icon) || reg.defaultIcon || 'sparkles';
  const palette = (reg && reg.palette) || {};
  const theme = hit && hit.theme;
  const color = (hit && hit.color)
    || (theme && palette[theme])
    || palette.default
    || '#5B6472';
  return { icon, color };
}

/** 图标是随包资源：内容相同就不重写，避免把自己的产物当成“原件”备份 */
function writeAsset(dest, buffer) {
  if (fs.existsSync(dest)) {
    let same = false;
    try {
      same = fs.readFileSync(dest).equals(buffer);
    } catch {
      same = false;
    }
    if (same) return;
    backupFile(dest);
    fs.writeFileSync(dest, buffer);
    markApplied(dest);
    return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buffer);
  recordCreated(dest);
}

// 自己写入的图标文件都叫 codexzh-<icon>.png（v4 历史版本是 .svg），与第三方
// 品牌图标区分开，这样只有「我们自己的产物」会被升级或清理，品牌图标永不动。
const OWN_ICON = /^assets\/codexzh-([a-z0-9-]+)\.(?:png|svg)$/;

// Remotion 系列自带的 ./assets/remotion-icon.svg 是官方占位图：十几个技能
// 共用同一张深色方块，列表里根本分不出谁是谁。它等于「没有图标」，允许
// 本包覆盖；Semgrep、CodeQL 那类真实品牌图标仍然原样保留。
const PLACEHOLDER_ICON = /^\.?\/?assets\/remotion-icon\.svg$/i;

function applySkillIcons(reg, write) {
  const stats = {
    added: 0,
    updated: 0,
    kept: 0,
    brands: 0,
    errors: 0,
    total: 0,
    icons: new Set(),
    missing: new Set(),
  };
  const paletteValues = new Set(
    Object.values((reg && reg.palette) || {}).map((v) => String(v).toLowerCase()),
  );

  for (const target of listSkillTargets()) {
    stats.total++;
    const yamlFile = path.join(target.dir, 'agents', 'openai.yaml');
    let before = '';
    try {
      if (fs.existsSync(yamlFile)) before = fs.readFileSync(yamlFile, 'utf8');
    } catch {
      stats.errors++;
      continue;
    }
    const fields = readInterfaceFields(before);
    const own = OWN_ICON.exec(fields.icon_small || '');
    const legacy = isLegacyOwnData(fields.icon_small);
    const placeholder = PLACEHOLDER_ICON.test(fields.icon_small || '');
    if (fields.icon_small && !own && !legacy && !placeholder) {
      // CodeQL、Semgrep 等真实第三方品牌图标一律保留
      stats.brands++;
      continue;
    }

    const { icon, color } = resolveSkillIcon(reg, target.key);
    stats.icons.add(icon);
    const pngName = `${icon}-${String(color).replace('#', '').toLowerCase()}.png`;
    const src = path.join(ICON_PNG_DIR, pngName);
    if (!fs.existsSync(src)) {
      stats.missing.add(pngName);
      stats.errors++;
      continue;
    }

    const png = fs.readFileSync(src);
    const relIcon = `assets/codexzh-${icon}.png`;
    const assetPath = path.join(target.dir, 'assets', `codexzh-${icon}.png`);

    const desired = [];
    if (fields.icon_small !== relIcon) desired.push(['icon_small', relIcon]);
    const largeIsOurs = !fields.icon_large
      || OWN_ICON.test(fields.icon_large)
      || isLegacyOwnData(fields.icon_large)
      || PLACEHOLDER_ICON.test(fields.icon_large);
    if (largeIsOurs && fields.icon_large !== relIcon) desired.push(['icon_large', relIcon]);
    const colorIsOurs = placeholder
      || !fields.brand_color
      || paletteValues.has(String(fields.brand_color).toLowerCase());
    if (colorIsOurs && String(fields.brand_color || '').toLowerCase() !== color.toLowerCase()) {
      desired.push(['brand_color', color]);
    }

    let result;
    try {
      result = patchInterface(before, desired);
    } catch {
      stats.errors++;
      continue;
    }

    let assetStale = true;
    try {
      assetStale = !fs.existsSync(assetPath) || !fs.readFileSync(assetPath).equals(png);
    } catch {
      assetStale = true;
    }
    if (!result.changed && !assetStale) {
      stats.kept++;
      continue;
    }

    if (write) {
      try {
        writeAsset(assetPath, png);
        // 清掉本包历史遗留的图标文件（v4 的 .svg、改名前的 .png），品牌图标不动
        try {
          const assetsDir = path.join(target.dir, 'assets');
          for (const name of fs.readdirSync(assetsDir)) {
            if (name === `codexzh-${icon}.png`) continue;
            if (!/^codexzh-[a-z0-9-]+\.(?:png|svg)$/.test(name)) continue;
            fs.unlinkSync(path.join(assetsDir, name));
          }
        } catch {}
        if (result.changed) writeWithBackup(yamlFile, result.text);
      } catch {
        stats.errors++;
        continue;
      }
    }
    if (fields.icon_small) stats.updated++;
    else stats.added++;
  }

  return {
    added: stats.added,
    updated: stats.updated,
    kept: stats.kept,
    brands: stats.brands,
    errors: stats.errors,
    total: stats.total,
    distinct: stats.icons.size,
    missing: [...stats.missing],
  };
}

/* ------------------------------ 还原 ------------------------------ */

function restore() {
  let restored = 0;
  let removed = 0;
  let skipped = 0;
  const index = fs.existsSync(BACKUP_INDEX) ? loadIndex() : { files: {} };

  for (const [abs, rec] of Object.entries(index.files)) {
    if (!fs.existsSync(abs)) continue;
    const current = sha256(fs.readFileSync(abs));
    if (rec.appliedSha && current !== rec.appliedSha) { skipped++; continue; }
    if (rec.existed) {
      const backup = rec.backup ? path.join(PACKAGE_ROOT, rec.backup) : null;
      if (backup && fs.existsSync(backup)) {
        fs.copyFileSync(backup, abs);
        restored++;
      }
    } else {
      fs.unlinkSync(abs);
      removed++;
      try {
        const dir = path.dirname(abs);
        if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
      } catch {}
    }
  }

  // 兼容 v3：backup/locale 下按 CODEX_HOME 相对路径存放的旧备份
  if (fs.existsSync(BACKUP_ROOT)) {
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (dir === BACKUP_ROOT && (entry.name === 'files' || entry.name === 'index.json')) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) { walk(full); continue; }
        const rel = path.relative(BACKUP_ROOT, full);
        const target = path.join(CODEX_HOME, rel);
        if (!fs.existsSync(target)) continue;
        if (index.files[realTarget(target)]) continue;
        fs.copyFileSync(full, target);
        restored++;
      }
    };
    walk(BACKUP_ROOT);
  }

  log(`已还原 ${restored} 个文件，删除 ${removed} 个汉化包新建文件，跳过 ${skipped} 个已被修改文件（重启 Codex 后生效）`);
  return restored + removed;
}

/* ------------------------------ 入口 ------------------------------ */

function main() {
  const mode = process.argv[2] || 'apply';
  if (mode === '--restore') {
    restore();
    return;
  }

  const { map: cards, malformed } = loadCards();
  const targets = listSkillTargets();
  const foundKeys = new Set(targets.map((t) => t.key));

  if (mode === '--dump-missing') {
    const missing = targets.map((t) => t.key).filter((key) => !cards.has(key));
    const extra = [...cards.keys()].filter((key) => !foundKeys.has(key));
    process.stdout.write(JSON.stringify({ missing, extra }, null, 2) + '\n');
    return;
  }

  const skills = readJson(path.join(HERE, 'skills.json')) || { skills: {} };
  const plugins = readJson(path.join(HERE, 'plugins.json')) || { plugins: {}, categories: {} };
  const write = mode !== '--status';

  const s = applySkills(skills, write, cards);
  const p = applyPlugins(plugins, write);
  const c = applySkillCards(cards, write);
  const iconRegistry = loadIconRegistry();
  const i = applySkillIcons(iconRegistry, write);

  log(
    `skills: changed=${s.changed} already-zh=${s.skipped} unmatched=${s.missing} | ` +
    `plugins: changed=${p.changed} already-zh=${p.skipped} unmatched=${p.missing} ` +
    `marketplace-files=${p.marketChanged}`,
  );
  log(
    `skill-cards: created=${c.created} updated=${c.updated} kept=${c.kept} ` +
    `unmatched=${c.unmatched} errors=${c.errors} total=${c.total} dict=${cards.size}`,
  );
  log(
    `skill-icons: added=${i.added} updated=${i.updated} kept=${i.kept} ` +
    `brand=${i.brands} errors=${i.errors} total=${i.total} distinct=${i.distinct} ` +
    `missing=${i.missing.length ? i.missing.join(',') : '-'}`,
  );
  for (const sample of s.samples) log(`skills: 简介缺词条 -> ${sample}`);
  const extra = [...cards.keys()].filter((key) => !foundKeys.has(key));
  if (extra.length) log(`skill-cards: 词库里有 ${extra.length} 项找不到技能目录 -> ${extra.join(', ')}`);
  for (const sample of c.samples) log(`skill-cards: 未收录技能 -> ${sample}`);
  for (const bad of malformed) log(`skill-cards: TSV 行格式错误 -> ${bad}`);
  if (mode === '--status') log('status only, nothing written to disk');
}

main();
