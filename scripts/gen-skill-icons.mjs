#!/usr/bin/env node
/**
 * 由 CodexZH/app/locale/skill-icons.json 生成技能卡片图标。
 *
 * 字形取自 lucide-react（ISC 许可，见 icons/LICENSE-lucide.txt），统一排版为
 * 32×32 圆角方块 + 白色线条字形。底色用 __COLOR__ 占位，安装时由
 * apply.mjs 按分类替换成实际颜色，因此同一字形可复用到不同色系。
 *
 * 用法：node scripts/gen-skill-icons.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const LOCALE = path.join(ROOT, 'CodexZH', 'app', 'locale');
const LUCIDE_DIR = path.join(ROOT, 'source', 'client', 'node_modules', 'lucide-react', 'dist', 'esm', 'icons');
const OUT_DIR = path.join(LOCALE, 'icons');

const registry = JSON.parse(fs.readFileSync(path.join(LOCALE, 'skill-icons.json'), 'utf8'));
const names = [...new Set([
  ...Object.values(registry.skills || {}).map((v) => v.icon),
  ...(registry.rules || []).map((r) => r.icon),
  registry.defaultIcon,
].filter(Boolean))].sort();

const esc = (s) => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

function renderNode(node) {
  const [tag, props] = node;
  const attrs = Object.entries(props || {})
    .filter(([k]) => k !== 'key')
    .map(([k, v]) => `${k}="${esc(v)}"`)
    .join(' ');
  return `    <${tag} ${attrs}/>`;
}

function tile(nodes, label) {
  const glyph = nodes.map(renderNode).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" role="img" aria-label="${esc(label)}" data-codexzh="skill" data-codexzh-icon="${esc(label)}">
  <title>${esc(label)}</title>
  <rect width="32" height="32" rx="9" fill="__COLOR__"/>
  <g transform="translate(5.6 5.6) scale(0.8667)" fill="none" stroke="#FFFFFF" stroke-width="2.05" stroke-linecap="round" stroke-linejoin="round">
${glyph}
  </g>
</svg>
`;
}

fs.mkdirSync(OUT_DIR, { recursive: true });

let written = 0;
const failed = [];
for (const name of names) {
  const file = path.join(LUCIDE_DIR, `${name}.js`);
  if (!fs.existsSync(file)) {
    failed.push(`${name}: 缺少 lucide 源文件`);
    continue;
  }
  let mod;
  try {
    mod = await import(pathToFileURL(file).href);
  } catch (err) {
    failed.push(`${name}: ${err && err.message ? err.message : err}`);
    continue;
  }
  const nodes = mod.__iconNode;
  if (!Array.isArray(nodes) || nodes.length === 0) {
    failed.push(`${name}: __iconNode 为空`);
    continue;
  }
  fs.writeFileSync(path.join(OUT_DIR, `${name}.svg`), tile(nodes, name), 'utf8');
  written++;
}

const licenseSrc = path.join(ROOT, 'source', 'client', 'node_modules', 'lucide-react', 'LICENSE');
if (fs.existsSync(licenseSrc)) {
  const license = fs.readFileSync(licenseSrc, 'utf8').trimEnd();
  fs.writeFileSync(
    path.join(OUT_DIR, 'LICENSE-lucide.txt'),
    `${license}\n\n本目录的 SVG 由 lucide-react 的图形数据生成（32×32 圆角方块排版），随 CodexZH 汉化包一同分发。\n`,
    'utf8',
  );
}

console.log(`icons: written=${written} total=${names.length} output=${path.relative(ROOT, OUT_DIR)}`);
if (failed.length) {
  for (const item of failed) console.error(`icons: 失败 -> ${item}`);
  process.exitCode = 1;
}
