#!/usr/bin/env node
/**
 * 把 CodexZH/app/locale/icons/*.svg 渲染成 PNG（技能卡片真正使用的图标）。
 *
 * 为什么不是 SVG：
 *   Codex 前端把「assets/*.svg」当单色掩膜渲染（mask-image + currentColor），
 *   彩色圆角底会被压成一整块纯色方块；而后端又只接受 assets/ 下的路径，
 *   拒收 data: URL（日志：ignoring interface.icon_small: icon path must be
 *   under assets/）。扩展名换成 .png 后，后端照样认，前端走 <img> 彩色分支。
 *
 * 输出：CodexZH/app/locale/icons-png/<icon>-<颜色>.png（128×128，圆角透明）
 * 依赖：构建时用本机 Google Chrome 做矢量栅格化；汉化包内直接带生成好的
 *       PNG，最终用户不需要 Chrome，也不需要 Node 之外的任何东西。
 *
 * 用法：
 *   node scripts/gen-skill-icon-png.mjs           # 只补缺失或过期的
 *   node scripts/gen-skill-icon-png.mjs --force   # 全部重画
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const LOCALE = path.join(ROOT, 'CodexZH', 'app', 'locale');
const SVG_DIR = path.join(LOCALE, 'icons');
const OUT_DIR = path.join(LOCALE, 'icons-png');
const CARDS = path.join(LOCALE, 'skill-cards.tsv');

const SIZE = 128;
const FORCE = process.argv.includes('--force');

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(os.homedir(), 'AppData', 'Local', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

const registry = JSON.parse(fs.readFileSync(path.join(LOCALE, 'skill-icons.json'), 'utf8'));
const palette = registry.palette || {};
const defaultIcon = registry.defaultIcon || 'sparkles';

/** 与 apply.mjs 的 resolveSkillIcon 保持一致：先查 skills，再按 rules 正则匹配 */
function resolveIcon(key) {
  let hit = (registry.skills && registry.skills[key]) || null;
  if (!hit) {
    for (const rule of registry.rules || []) {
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
  const icon = (hit && hit.icon) || defaultIcon;
  const color = (hit && hit.color)
    || (hit && hit.theme && palette[hit.theme])
    || palette.default
    || '#5B6472';
  return { icon, color };
}

function readKeys() {
  if (!fs.existsSync(CARDS)) return [];
  const lines = fs.readFileSync(CARDS, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
  const keys = [];
  for (const line of lines) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const key = line.split('|')[0].trim();
    if (key) keys.push(key);
  }
  return keys;
}

const pairs = new Map();
for (const key of readKeys()) {
  const { icon, color } = resolveIcon(key);
  if (!pairs.has(icon)) pairs.set(icon, new Set());
  pairs.get(icon).add(String(color).toLowerCase());
}
// 兜底：默认图标 + 规则里出现的分类，避免将来新增技能时缺图
if (!pairs.has(defaultIcon)) pairs.set(defaultIcon, new Set());
pairs.get(defaultIcon).add(String(palette.default || '#5B6472').toLowerCase());
for (const rule of registry.rules || []) {
  if (!rule || !rule.icon) continue;
  const color = rule.color || (rule.theme && palette[rule.theme]) || palette.default;
  if (!color) continue;
  if (!pairs.has(rule.icon)) pairs.set(rule.icon, new Set());
  pairs.get(rule.icon).add(String(color).toLowerCase());
}

const jobs = [];
for (const [icon, colors] of [...pairs.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  for (const color of [...colors].sort()) {
    jobs.push({ icon, color, out: path.join(OUT_DIR, `${icon}-${color.replace('#', '')}.png`) });
  }
}

if (jobs.length === 0) {
  console.error('没有可渲染的图标：先跑 node scripts/gen-skill-icons.mjs');
  process.exit(1);
}

const chrome = findChrome();
if (!chrome) {
  console.error('找不到 Google Chrome，可用 CHROME_PATH 指定 chrome.exe');
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'codexzh-icon-'));
const profileDir = path.join(workDir, 'profile');
const htmlFile = path.join(workDir, 'icon.html');
const pngFile = path.join(workDir, 'icon.png');

function isFresh(job) {
  if (FORCE) return false;
  if (!fs.existsSync(job.out)) return false;
  const svg = path.join(SVG_DIR, `${job.icon}.svg`);
  try {
    return fs.statSync(job.out).mtimeMs >= fs.statSync(svg).mtimeMs;
  } catch {
    return false;
  }
}

function verifyPng(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 70) return 'too small';
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < sig.length; i++) {
    if (buf[i] !== sig[i]) return 'bad signature';
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width !== SIZE || height !== SIZE) return `bad size ${width}x${height}`;
  return null;
}

let written = 0;
let skipped = 0;
const failed = [];

for (const job of jobs) {
  if (isFresh(job)) {
    skipped++;
    continue;
  }
  const svgFile = path.join(SVG_DIR, `${job.icon}.svg`);
  if (!fs.existsSync(svgFile)) {
    failed.push(`${job.icon}: 缺少 ${path.relative(ROOT, svgFile)}`);
    continue;
  }
  const svg = fs.readFileSync(svgFile, 'utf8').replace(/__COLOR__/g, job.color);
  const html = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent}svg{display:block;width:${SIZE}px;height:${SIZE}px}</style>${svg}`;
  fs.writeFileSync(htmlFile, html, 'utf8');
  if (fs.existsSync(pngFile)) fs.rmSync(pngFile);
  const result = spawnSync(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--default-background-color=00000000',
    `--user-data-dir=${profileDir}`,
    `--window-size=${SIZE},${SIZE}`,
    `--screenshot=${pngFile}`,
    `file:///${htmlFile.replace(/\\/g, '/')}`,
  ], { encoding: 'utf8', timeout: 60000 });
  if (!fs.existsSync(pngFile)) {
    failed.push(`${job.icon}@${job.color}: chrome 未产出 PNG（${String(result.stderr || result.status).slice(0, 120)}）`);
    continue;
  }
  const problem = verifyPng(pngFile);
  if (problem) {
    failed.push(`${job.icon}@${job.color}: ${problem}`);
    continue;
  }
  fs.copyFileSync(pngFile, job.out);
  written++;
}

fs.rmSync(workDir, { recursive: true, force: true });

console.log(`png-icons: written=${written} skipped=${skipped} total=${jobs.length} output=${path.relative(ROOT, OUT_DIR)}`);
if (failed.length) {
  for (const item of failed) console.error(`png-icons: 失败 -> ${item}`);
  process.exitCode = 1;
}
