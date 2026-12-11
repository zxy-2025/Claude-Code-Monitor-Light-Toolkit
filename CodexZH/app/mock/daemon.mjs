/**
 * CodexZH mock Statsig 守护进程（纯 Node，无 shell 依赖）
 *
 * 作用：
 *   1. 常驻运行 mock server.mjs
 *   2. 子进程崩溃/退出后 3 秒自动拉起（自愈）
 *   3. 单实例：使用锁文件选主。已有实例在跑时本进程不抢端口，
 *      而是驻留等待；一旦持锁实例消失，立即接管并拉起 server。
 *
 * 启动方式：
 *   - 开机自启：启动文件夹里的 CodexZH-Mock.cmd -> startup.mjs -> 本文件
 *   - 手动/兜底：Launch-CodexZH.ps1 在检测不到健康实例时拉起本文件
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLock } from '../lockutil.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const SERVER = path.join(DIR, 'server.mjs');
const LOG_FILE = path.join(DIR, 'daemon.log');
const LOCK = createLock(path.join(DIR, 'daemon.lockdir'));
const SERVER_PID = path.join(DIR, 'server.pid');

function log(...a) {
  const line = new Date().toISOString() + ' ' + a.join(' ') + '\n';
  try { fs.appendFileSync(LOG_FILE, line); } catch {}
  console.log(line.trim());
}

// ---- 端口探测 ----
function portInUse(port) {
  return new Promise((resolve) => {
    const s = net.createConnection({ host: '127.0.0.1', port }, () => {
      s.destroy();
      resolve(true);
    });
    s.on('error', () => resolve(false));
    s.setTimeout(800, () => { s.destroy(); resolve(false); });
  });
}

// ---- 进程存活探测 ----
function pidAlive(pid) {
  if (!pid || !Number.isFinite(pid)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

function readLock() {
  return LOCK.owner();
}

// Try to claim the lock. Returns true on success, false if someone else owns it.
function claimLock() {
  return LOCK.claim();
}

function releaseLock() {
  LOCK.release();
}

// ---- server 子进程管理 ----
let child = null;
let stopping = false;

function readServerPid() {
  try {
    const pid = Number.parseInt(fs.readFileSync(SERVER_PID, 'utf8').trim(), 10);
    return Number.isFinite(pid) ? pid : null;
  } catch { return null; }
}

function writeServerPid(pid) {
  try { fs.writeFileSync(SERVER_PID, String(pid)); } catch {}
}

function clearServerPid() {
  try { if (fs.existsSync(SERVER_PID)) fs.unlinkSync(SERVER_PID); } catch {}
}

/** 上一代 daemon 留下的孤儿 server 是否还在跑？ */
function orphanServerAlive() {
  const pid = readServerPid();
  return !!(pid && pidAlive(pid));
}

let orphanTimer = null;

/** 复用孤儿 server，同时盯着它：它一挂就接管 */
function monitorOrphan() {
  if (orphanTimer) return;
  orphanTimer = setInterval(async () => {
    if (stopping) { clearInterval(orphanTimer); orphanTimer = null; return; }
    const pid = readServerPid();
    if (pid && pidAlive(pid)) return;
    clearInterval(orphanTimer);
    orphanTimer = null;
    log('daemon: the reused mock server is gone, taking over');
    clearServerPid();
    if (await portInUse(443)) {
      monitorOrphan();
      return;
    }
    startChild();
  }, 5000);
}

function startChild() {
  if (child || stopping) return;
  // detached: the mock server must survive the death of its supervisor, so it
  // must not share this process' console (console teardown would kill it).
  child = spawn(process.execPath, [SERVER], {
    cwd: DIR,
    stdio: 'ignore',
    detached: true,
    windowsHide: true,
  });
  child.unref();
  writeServerPid(child.pid);
  log(`daemon: server started (pid=${child.pid})`);
  child.on('exit', (code, sig) => {
    child = null;
    clearServerPid();
    if (stopping) return;
    log(`daemon: server exited (code=${code} signal=${sig}), restarting in 3s`);
    setTimeout(startChild, 3000);
  });
  child.on('error', () => {
    child = null;
    clearServerPid();
    if (!stopping) setTimeout(startChild, 3000);
  });
}

async function beginServing() {
  if (await portInUse(443)) {
    if (orphanServerAlive()) {
      // Our own orphan from a previous generation is still serving -- reuse it
      // instead of fighting it for the port.
      log(`daemon: reusing the still-running mock server (pid=${readServerPid()}).`);
      monitorOrphan();
      return true;
    }
    // Port still held by something else that is not ours -> wait for it.
    log('daemon: port 443 occupied by a foreign process, waiting.');
    return false;
  }
  log('daemon: starting, supervising', SERVER);
  startChild();
  return true;
}

async function main() {
  // Keep-alive: the supervised server is detached and unref'ed, so nothing
  // else holds the event loop open -- without this the daemon would exit
  // immediately after handing the server off.
  setInterval(() => {}, 1 << 30);

  if (claimLock()) {
    const ok = await beginServing();
    if (!ok) {
      // Could not bind; keep the lock but retry shortly.
      setTimeout(() => { if (!child) beginServing(); }, 3000);
    }
    return;
  }

  const owner = readLock();
  log(`daemon: another instance owns the lock (pid=${owner}); standing by to take over.`);
  const standby = setInterval(() => {
    if (stopping) { clearInterval(standby); return; }
    const cur = readLock();
    if (cur && cur !== process.pid && pidAlive(cur)) return; // still alive -> keep waiting
    // Owner gone (or lock released) -> claim it.
    if (claimLock()) {
      clearInterval(standby);
      log('daemon: lock released by previous owner, taking over.');
      beginServing();
    }
  }, 3000);
}

function shutdown() {
  if (stopping) return;
  stopping = true;
  log('daemon: shutting down (the mock server is left running)');
  releaseLock();
  if (orphanTimer) { clearInterval(orphanTimer); orphanTimer = null; }
  // NOTE: the server is detached on purpose -- killing it here would take the
  // mock service down together with the supervisor.
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('exit', releaseLock);

main();
