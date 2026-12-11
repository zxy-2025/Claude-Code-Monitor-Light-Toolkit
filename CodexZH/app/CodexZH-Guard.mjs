/**
 * CodexZH Guard —— 原生启动兜底（尽早接管，尽量无感）
 *
 * 场景：用户从开始菜单 / 任务栏 / MSIX 图标直接启动 Codex，
 *       这类启动方式无法携带 Chromium 参数 → 界面会是英文。
 *
 * 方案：常驻监视 ChatGPT.exe 主进程，一旦发现它没有携带
 *       --host-resolver-rules 参数，就在界面渲染之前把整个应用
 *       完全结束掉，再用带映射参数的启动器重新拉起。
 *
 * 关键点（踩过的坑）：
 *   - 必须杀掉【全部】ChatGPT.exe。只杀主进程会留下 renderer/utility 子进程，
 *     此时 ApplicationActivationManager 只会激活已有实例并【丢弃新参数】，
 *     导致重启后依然没有映射参数（表现为"guard 好像没生效"）。
 *   - 只处理"新出现且无参"的主进程，正常带参启动完全不受干预，
 *     不会形成强杀重启循环。
 *   - mock 服务必须在线，否则重启后依旧拿不到 enable_i18n=true。
 *   - 单实例选主：多个入口（注册表自启 / 启动文件夹 / 计划任务）可能
 *     同时拉起 guard，用锁文件保证只有一个在干活，其余待命接管。
 */
import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLock } from './lockutil.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const LOG = path.join(ROOT, 'guard.log');
const LOCK = createLock(path.join(ROOT, 'guard.lockdir'));
const WATCHER = path.join(ROOT, 'CodexZH-Watch.ps1');
const MARKER = '--host-resolver-rules';

function log(...a) {
  const line = new Date().toISOString() + ' ' + a.join(' ') + '\n';
  try { fs.appendFileSync(LOG, line); } catch {}
  console.log(line.trim());
}

// ---------------- 单实例锁 ----------------
function pidAlive(pid) {
  if (!pid || !Number.isFinite(pid)) return false;
  try { process.kill(pid, 0); return true; }
  catch (e) { return e.code === 'EPERM'; }
}

function readLock() {
  return LOCK.owner();
}

function claimLock() {
  return LOCK.claim();
}

function releaseLock() {
  LOCK.release();
}

// ---------------- 工具 ----------------
function ps(cmd) {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-Command', cmd], { windowsHide: true }, (err, stdout) => {
      resolve(err ? '' : String(stdout || ''));
    });
  });
}

function portInUse(port) {
  return new Promise((resolve) => {
    const s = net.createConnection({ host: '127.0.0.1', port }, () => { s.destroy(); resolve(true); });
    s.on('error', () => resolve(false));
    s.setTimeout(800, () => { s.destroy(); resolve(false); });
  });
}

/**
 * 统计当前存活的 ChatGPT.exe 数量。
 * 用 tasklist.exe 而不是 Get-CimInstance：单次调用约 50~80ms，
 * 而每次 exec powershell.exe 要 200~400ms，在等待退出的关键路径上
 * 这个差距会被循环放大。
 */
function countChatGPT() {
  return new Promise((resolve) => {
    execFile('tasklist.exe', ['/FI', 'IMAGENAME eq ChatGPT.exe', '/NH'],
      { windowsHide: true }, (err, stdout) => {
        if (err) return resolve(-1);
        resolve((String(stdout || '').match(/ChatGPT\.exe/gi) || []).length);
      });
  });
}

/** 强制结束全部 ChatGPT.exe（直接调 taskkill.exe，省掉 powershell 启动开销） */
function taskkillAll() {
  return new Promise((resolve) => {
    execFile('taskkill.exe', ['/F', '/IM', 'ChatGPT.exe', '/T'],
      { windowsHide: true }, () => resolve());
  });
}

/** 确保 mock Statsig 服务在线，否则重启 Codex 也没有中文 */
async function ensureMock() {
  if (await portInUse(443)) return true;
  const daemon = path.join(ROOT, 'mock', 'daemon.mjs');
  if (!fs.existsSync(daemon)) return false;
  log('mock not listening on 443, starting daemon');
  const out = fs.openSync(path.join(ROOT, 'mock', 'daemon.log'), 'a');
  const child = spawn(process.execPath, [daemon], {
    cwd: path.join(ROOT, 'mock'),
    stdio: ['ignore', out, out],
    windowsHide: true,
  });
  child.on('error', (e) => log('daemon spawn error: ' + e.message));
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 150));
    if (await portInUse(443)) return true;
  }
  return false;
}

// ---------------- 状态 ----------------
let busy = false;
let lastHandled = 0;
let seenHealthy = false;
let stopping = false;

/** 接管一个无参数启动的主进程 */
async function takeover(pid, age) {
  const now = Date.now();
  if (now - lastHandled < 20000) return;   // 20s 内不重复干预
  lastHandled = now;
  log(`detected unmanaged launch (pid=${pid}, age=${age}s), restarting with i18n args`);

  const mockOk = await ensureMock();
  if (!mockOk) log('warning: mock service still unavailable; relaunch may stay English');

  // 结束整个应用（不只是主进程），否则单实例锁会让新参数被丢弃。
  // taskkill 本身可能耗时较久（它要遍历进程树），所以不阻塞等待它返回，
  // 而是同时用 Node 原生的进程探测等待【主进程】消失 —— 主进程一消失，
  // 单实例锁就释放了，可以立刻重启，无需干等所有子进程收尾。
  const killStart = Date.now();
  const killer = taskkillAll();

  // 立即强杀主进程：Windows 上 process.kill(pid,'SIGKILL') 直接调用
  // TerminateProcess，比等 taskkill 遍历完进程树快一个数量级。
  try { process.kill(pid, 'SIGKILL'); } catch { }

  let mainGone = false;
  for (let i = 0; i < 200; i++) {          // 最多 10s
    if (!pidAlive(pid)) { mainGone = true; break; }
    await new Promise(r => setTimeout(r, 50));
  }
  await killer;

  // 给剩余子进程一点收尾时间（最多 1.5s），它们可能还占着端口。
  let remaining = -1;
  for (let i = 0; i < 15; i++) {
    remaining = await countChatGPT();
    if (!Number.isFinite(remaining) || remaining === 0) break;
    await new Promise(r => setTimeout(r, 100));
  }
  log(`old instance terminated (mainGone=${mainGone}, remaining=${remaining}, ${Date.now() - killStart}ms)`);

  const ps1 = path.join(ROOT, 'Launch-CodexZH.ps1');
  const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1];
  // 可选调试端口（e2e 测试用）
  const dbg = process.env.CODEXZH_GUARD_PORT;
  if (dbg && /^\d+$/.test(dbg)) args.push('-Port', dbg);
  const outLog = path.join(ROOT, 'launch.log');
  const out = fs.openSync(outLog, 'a');
  // NOTE: do NOT use detached:true here -- on this machine a detached child
  // process is created but never actually executes, so the relaunch would
  // silently do nothing. A normal child keeps working, and since the guard
  // itself is a long-lived process the launcher lives long enough.
  const child = spawn('powershell.exe', args, { stdio: ['ignore', out, out], windowsHide: true });
  child.on('error', (e) => log('relaunch spawn error: ' + e.message));
  child.on('exit', (code) => log(`relaunch exited (code=${code})`));
  log('relaunched via Launch-CodexZH.ps1');
}

// ---------------- 监视器 ----------------
let watcher = null;
let lastWatcherContent = null;
let knownPids = new Set();
const WATCHER_PID = path.join(ROOT, 'watcher.pid');
const WATCHER_OUT = path.join(ROOT, 'watcher.out');

function readWatcherPid() {
  try {
    const pid = Number.parseInt(fs.readFileSync(WATCHER_PID, 'utf8').trim(), 10);
    return Number.isFinite(pid) ? pid : null;
  } catch { return null; }
}

/**
 * 清理上一代 guard 留下的孤儿 watcher（否则它会永远空转占 CPU）。
 * 除了 watcher.pid 记录的进程，还要扫一遍系统里所有跑着
 * CodexZH-Watch.ps1 的 powershell 进程 —— pid 文件有可能被覆盖或丢失。
 *
 * 两个必须遵守的约束（都踩过坑）：
 *
 * 1) 必须精确限定在【本安装目录】下。
 *    早期版本用的是通配符 '*CodexZH-Watch.ps1*'，会把其它安装目录
 *    （例如迁移测试时留下的另一份实例）的 watcher 一并杀掉，
 *    导致那套实例的 guard 失去监视器。多实例共存时这是致命的。
 *
 * 2) 过滤必须在【Node 侧】做，不能把 watcher 路径拼进 powershell 的命令行。
 *    因为扫描命令本身的命令行里就会含有该路径 → 进程会把自己匹配上并
 *    杀掉自己（日志里表现为 "killing stray watcher (pid=<扫描进程自己>)"），
 *    扫描结果永远拿不到。
 */
function killOrphanWatcher() {
  const killed = new Set();

  const pid = readWatcherPid();
  if (pid && pidAlive(pid) && pid !== watcher?.pid) {
    log(`killing orphan watcher (pid=${pid})`);
    try { process.kill(pid); killed.add(String(pid)); } catch {}
  }

  // Sweep for any other watcher process of THIS installation still running.
  // NOTE: the command line below deliberately contains no watcher path --
  // the filtering happens in JS, see the comment above.
  ps(`Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -Property ProcessId, CommandLine |
      ForEach-Object { "$($_.ProcessId)|$($_.CommandLine)" }`).then((out) => {
    const needle = WATCHER.toLowerCase();
    for (const line of String(out).split(/\r?\n/).map(s => s.trim()).filter(Boolean)) {
      const sep = line.indexOf('|');
      if (sep < 0) continue;
      const p = line.slice(0, sep).trim();
      const cmd = line.slice(sep + 1).toLowerCase();
      if (!/^\d+$/.test(p)) continue;
      if (p === String(watcher?.pid) || killed.has(p)) continue;
      if (p === String(process.pid)) continue;
      if (!cmd.includes(needle)) continue;   // 只清理属于本安装目录的 watcher
      log(`killing stray watcher (pid=${p})`);
      try { process.kill(Number(p)); } catch {}
    }
  }).catch(() => {});

  try { fs.unlinkSync(WATCHER_PID); } catch {}
}

function startWatcher() {
  if (!fs.existsSync(WATCHER)) {
    log(`watcher script missing: ${WATCHER}`);
    return;
  }
  killOrphanWatcher();
  // NOTE: the watcher is NOT detached. DETACHED_PROCESS makes powershell.exe
  // exit immediately with code 0 on this machine, and a non-detached child
  // would die with this guard's console. Instead the watcher writes its result
  // to watcher.out and we poll that file -- the watcher is therefore free to
  // outlive us, and the next guard reclaims it via watcher.pid.
  watcher = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', WATCHER], {
    stdio: 'ignore',
    windowsHide: true,
  });
  try { fs.writeFileSync(WATCHER_PID, String(watcher.pid)); } catch {}
  watcher.on('exit', (code) => {
    log(`watcher exited (code=${code}), restarting in 2s`);
    watcher = null;
    if (!stopping) setTimeout(startWatcher, 2000);
  });
  watcher.on('error', (e) => log('watcher spawn error: ' + e.message));
  log('watcher started (pid=' + watcher.pid + ')');
}

/** 轮询 watcher.out —— 内容变化即代表 Codex 主进程列表发生了变化 */
function pollWatcherFile() {
  if (stopping) return;
  let content;
  try { content = fs.readFileSync(WATCHER_OUT, 'utf8'); } catch { return; }
  if (content === lastWatcherContent) return;
  lastWatcherContent = content;
  handleRows(content.split(/\r?\n/).map(s => s.trim()).filter(Boolean));
}

function handleRows(rows) {
  if (!rows.length) return;

  for (const row of rows) {
    const p1 = row.indexOf('|');
    if (p1 < 0) continue;
    const pid = row.slice(0, p1).trim();
    const cmd = row.slice(p1 + 1);

    if (cmd.includes(MARKER)) {
      if (!seenHealthy) {
        seenHealthy = true;
        log(`ok: pid=${pid} launched with i18n args`);
      }
      knownPids.add(pid);
      continue;
    }

    if (knownPids.has(pid)) continue;   // 已经处理过
    knownPids.add(pid);

    if (busy) continue;
    busy = true;
    takeover(pid, 0)
      .catch(e => log('takeover error', e && e.message))
      .finally(() => { busy = false; });
    break;   // 一次只处理一个
  }
}

// ---------------- 双向自愈 ----------------
// startup.mjs 会在 guard 挂掉时重新拉起它；这里做反向的一环：
// 如果 supervisor（startup）被杀掉，guard 就把 startup 重新拉起来。
// 两者互相守护，任何一个组件消失都能自动恢复，无需外部调度器。
const STARTUP = path.join(ROOT, 'mock', 'startup.mjs');
const STARTUP_LOCK_DIR = path.join(ROOT, 'mock', 'startup.lockdir');

function supervisorAlive() {
  let pid = null;
  try { pid = Number.parseInt(fs.readFileSync(path.join(STARTUP_LOCK_DIR, 'pid'), 'utf8').trim(), 10); }
  catch { return false; }
  return Number.isFinite(pid) && pidAlive(pid);
}

async function checkSupervisor() {
  if (stopping) return;
  if (supervisorAlive()) return;
  if (!fs.existsSync(STARTUP)) return;
  log('supervisor (startup.mjs) is not running, restarting it');
  const out = fs.openSync(path.join(ROOT, 'mock', 'startup.log'), 'a');
  const child = spawn(process.execPath, [STARTUP], {
    cwd: path.join(ROOT, 'mock'),
    stdio: ['ignore', out, out],
    windowsHide: true,
  });
  child.on('error', (e) => log('supervisor spawn error: ' + e.message));
  child.on('exit', (code) => log(`supervisor exited (code=${code})`));
}

// ---------------- 入口 ----------------
function shutdown() {
  if (stopping) return;
  stopping = true;
  log('shutting down (the watcher is left running and will be reclaimed by the next guard)');
  releaseLock();
  // NOTE: the watcher.pid file is intentionally kept -- the next guard reads it
  // to clean up this orphan, otherwise it would spin on forever.
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('exit', releaseLock);

/** 监视器是否还在产出结果（文件时间戳有更新）？ */
function watcherAlive() {
  if (watcher && !watcher.killed) return true;
  try {
    const st = fs.statSync(WATCHER_OUT);
    return Date.now() - st.mtimeMs < 5000;   // 5 秒内有更新
  } catch { return false; }
}

function startPolling() {
  setInterval(pollWatcherFile, 150);
  // 如果监视器死了（被杀 / 崩溃），重新拉起一个
  setInterval(() => {
    if (stopping) return;
    if (!watcherAlive()) {
      log('watcher is not alive, restarting it');
      try { if (watcher) watcher.kill(); } catch {}
      watcher = null;
      startWatcher();
    }
  }, 5000);
}

if (!claimLock()) {
  const owner = readLock();
  log(`another guard instance owns the lock (pid=${owner}); standing by (max 60s).`);
  let waited = 0;
  const standby = setInterval(() => {
    if (stopping) { clearInterval(standby); return; }
    const cur = readLock();
    if (!cur || cur === process.pid || !pidAlive(cur)) {
      if (claimLock()) {
        clearInterval(standby);
        log('lock released by previous owner, taking over.');
        startWatcher();
        startPolling();
      }
      return;
    }
    waited += 3000;
    if (waited >= 60000) {
      clearInterval(standby);
      log('standby timeout: owner is healthy, exiting.');
      process.exit(0);
    }
  }, 3000);
} else {
  log('guard started');
  startWatcher();
  startPolling();
  setInterval(checkSupervisor, 10000);
}
