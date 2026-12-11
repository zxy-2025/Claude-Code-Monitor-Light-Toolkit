/**
 * CodexZH 统一开机入口（常驻监督者）
 *
 * 启动两个常驻组件：
 *   1. mock 守护（daemon.mjs）    —— 提供 enable_i18n=true 的 Statsig 配置
 *   2. 启动守卫（CodexZH-Guard.mjs）—— 兜底处理"从任务栏/开始菜单启动"的无参数场景
 *
 * 自愈能力：
 *   - 单实例选主：锁文件保证多入口（注册表 Run / 启动文件夹 / 计划任务）
 *     同时触发时只有一个实例真正监督，其余待命，持锁者死亡后自动接管。
 *   - 周期自检：每 5 秒检查 mock 端口与 guard 存活，缺失即拉起。
 *   - 子进程异常退出后 3 秒内重启。
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLock } from '../lockutil.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(DIR);
const LOG = path.join(DIR, 'startup.log');
const LOCK = createLock(path.join(DIR, 'startup.lockdir'));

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

// ---------------- 端口探测 ----------------
function portInUse(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const s = net.createConnection({ host, port }, () => { s.destroy(); resolve(true); });
    s.on('error', () => resolve(false));
    s.setTimeout(800, () => { s.destroy(); resolve(false); });
  });
}

// ---------------- 组件管理 ----------------
const children = [
  { name: 'mock', file: path.join(DIR, 'daemon.mjs') },
  { name: 'guard', file: path.join(ROOT, 'CodexZH-Guard.mjs') },
];

const procs = new Map();
const disabled = new Set();

function start(name, file) {
  if (procs.has(name)) return;
  if (!fs.existsSync(file)) {
    log(`skip ${name}: ${file} not found`);
    disabled.add(name);
    return;
  }
  // detached + stdio 'ignore' is essential: without it the children share this
  // process' console, and when the supervisor dies the console teardown kills
  // the daemon and the guard as well -- the whole stack would go down.
  // (The children write their own log files, so no stdout plumbing is needed.)
  const p = spawn(process.execPath, [file], {
    cwd: DIR,
    stdio: 'ignore',
    detached: true,
    windowsHide: true,
  });
  p.unref();
  p.on('exit', (code, sig) => {
    procs.delete(name);
    // Exit code 0 = the component decided it is not needed (e.g. another
    // instance already owns port 443). Do not restart in that case.
    if (code === 0) {
      log(`${name} exited cleanly (code=0), not restarting`);
      return;
    }
    log(`${name} exited (code=${code} sig=${sig}), restarting in 3s`);
    setTimeout(() => start(name, file), 3000);
  });
  p.on('error', (e) => { procs.delete(name); log(`${name} spawn error: ${e.message}`); });
  procs.set(name, p);
  log(`${name} started (pid=${p.pid})`);
}

// ---------------- 自检 ----------------
async function selfCheck() {
  if (stopping) return;

  // mock: 443 端口应可连接
  if (!disabled.has('mock')) {
    const ok = procs.has('mock') && (await portInUse(443));
    if (!ok) {
      log('self-check: mock not serving on 443, restarting mock component');
      try { procs.get('mock')?.kill(); } catch {}
      procs.delete('mock');
      start('mock', children[0].file);
    }
  }

  // guard: 进程存活即可（guard 内部自己会选主）
  if (!disabled.has('guard') && !procs.has('guard')) {
    log('self-check: guard is not running, restarting guard component');
    start('guard', children[1].file);
  }
}

let stopping = false;

function shutdown() {
  if (stopping) return;
  stopping = true;
  log('shutting down (children are left running so the mock/guard keep serving)');
  // NOTE: do NOT kill the children here. If this supervisor dies unexpectedly,
  // the daemon and the guard survive as orphans and keep the service alive;
  // the guard then relaunches the supervisor (see checkSupervisor in
  // CodexZH-Guard.mjs). Killing them would take the whole stack down.
  LOCK.release();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('exit', () => LOCK.release());

// ---------------- 入口 ----------------
async function main() {
  if (!LOCK.claim()) {
    const owner = LOCK.owner();
    log(`another startup instance owns the lock (pid=${owner}); standing by (max 10s).`);
    // 待命：持锁实例消失后接管；持锁实例一直健在则本进程自行退出，
    // 避免周期自愈反复触发时堆积大量待命进程。
    let waited = 0;
    const standby = setInterval(() => {
      if (stopping) { clearInterval(standby); return; }
      const cur = LOCK.owner();
      if (!cur || cur === process.pid || !pidAlive(cur)) {
        if (LOCK.claim()) {
          clearInterval(standby);
          log('lock released by previous owner, taking over.');
          boot();
        }
        return;
      }
      waited += 3000;
      if (waited >= 10000) {
        clearInterval(standby);
        log('standby timeout: owner is healthy, exiting.');
        process.exit(0);
      }
    }, 3000);
    return;
  }
  boot();
}

function boot() {
  log('startup entry: launching components');
  for (const c of children) start(c.name, c.file);
    // periodic locale (skills + plugins) re-apply
  (function localeHeartbeat() {
    const child = spawn(process.execPath, [path.join(ROOT, 'app', 'locale', 'apply.mjs')], {
      cwd: ROOT,
      stdio: 'ignore',
      detached: true,
      windowsHide: true,
      env: { ...process.env, CODEXZH_LOCALE_QUIET: '1' },
    });
    child.unref();
    child.on('error', () => {});
    setTimeout(localeHeartbeat, 600000);
  })();

  setInterval(selfCheck, 5000);
}

main();
