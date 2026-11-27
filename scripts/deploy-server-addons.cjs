/**
 * @file deploy-server-addons.cjs
 * @description Installs the dashboard's optional server-side add-ons into an installed
 * dashboard, without replacing the files the installer ships.
 *
 * The upstream installer owns `server/index.js` and `server/openapi-extra.js`. Copying our
 * versions over them would silently roll the server back to whatever release our checkout
 * happens to be on, so this script only *inserts* the two registrations it needs and leaves
 * every other line alone. Running it twice is a no-op.
 *
 * Usage: `node deploy-server-addons.cjs <app dir> <source repo dir>`
 *
 * @author Son Nguyen <hoangson091104@gmail.com>
 */
"use strict";

const fs = require("fs");
const path = require("path");

const appDir = process.argv[2];
const sourceDir = process.argv[3];

if (!appDir || !sourceDir) {
  console.error("usage: node deploy-server-addons.cjs <app dir> <source repo dir>");
  process.exit(1);
}

/** Files copied verbatim from the source checkout into the installed dashboard. */
const ADDED_FILES = [
  "server/lib/codex-ecosystem.js",
  "server/routes/codex-ecosystem.js",
  "server/openapi-extra/codex-ecosystem.js",
];

/**
 * Insert a block into a file when it is not already present.
 *
 * @param {string} file - Absolute path of the file.
 * @param {string} anchor - Text the block must be inserted after.
 * @param {string} block - Text to insert.
 * @param {string} marker - Text that proves the block is already there.
 */
function insertAfter(file, anchor, block, marker) {
  const original = fs.readFileSync(file, "utf8");
  if (original.includes(marker)) {
    console.log(`  already patched: ${path.basename(file)}`);
    return;
  }
  if (!original.includes(anchor)) {
    throw new Error(`anchor not found in ${file}: ${anchor}`);
  }
  const updated = original.replace(anchor, `${anchor}${block}`);
  fs.writeFileSync(file, updated, "utf8");
  const readBack = fs.readFileSync(file, "utf8");
  if (!readBack.includes(marker)) {
    throw new Error(`patch did not apply to ${file}`);
  }
  console.log(`  patched: ${path.basename(file)}`);
}

for (const relative of ADDED_FILES) {
  const from = path.join(sourceDir, relative);
  const to = path.join(appDir, relative);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  console.log(`  copied: ${relative}`);
}

insertAfter(
  path.join(appDir, "server", "index.js"),
  'const codexConfigRouter = require("./routes/codex-config");\n',
  'const codexEcosystemRouter = require("./routes/codex-ecosystem");\n',
  'require("./routes/codex-ecosystem")'
);

insertAfter(
  path.join(appDir, "server", "index.js"),
  '  app.use("/api/codex-config", codexConfigRouter);\n',
  '  app.use("/api/codex", codexEcosystemRouter);\n',
  'app.use("/api/codex", codexEcosystemRouter)'
);

insertAfter(
  path.join(appDir, "server", "openapi-extra.js"),
  'const codexConfig = require("./openapi-extra/codex-config");\n',
  'const codexEcosystem = require("./openapi-extra/codex-ecosystem");\n',
  'require("./openapi-extra/codex-ecosystem")'
);

insertAfter(
  path.join(appDir, "server", "openapi-extra.js"),
  "module.exports = combine(\n",
  "  codexEcosystem,\n",
  "codexEcosystem,"
);

console.log("server add-ons installed");
