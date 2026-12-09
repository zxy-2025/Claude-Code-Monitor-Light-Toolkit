/**
 * CodexZH 进程锁工具
 *
 * 为什么用【目录】而不是文件做锁：
 *   文件锁的写法是"以 O_EXCL 创建文件，再把 pid 写进去"，这两步之间存在
 *   窗口期 —— 另一个进程可能在文件刚创建、内容还是空的时候就读走 pid，
 *   解析失败后误判为"锁已失效"，于是两个进程同时持锁。本机实测就出现过
 *   两个 startup 同时启动、互相顶掉对方子进程的情况。
 *   mkdir 是原子的：要么创建成功，要么 EEXIST，不存在中间态。
 *
 * 用法：
 *   const lock = createLock(path.join(ROOT, 'guard.lockdir'));
 *   if (!lock.claim()) { ...stand by... }
 *   lock.release();
 */
import fs from 'node:fs';
import path from 'node:path';

function pidAlive(pid) {
  if (!pid || !Number.isFinite(pid)) return false;
  try { process.kill(pid, 0); return true; }
  catch (e) { return e.code === 'EPERM'; }
}

function readOwner(dir) {
  try {
    const pid = Number.parseInt(fs.readFileSync(path.join(dir, 'pid'), 'utf8').trim(), 10);
    return Number.isFinite(pid) ? pid : null;
  } catch { return null; }
}

export function createLock(dir) {
  let held = false;

  return {
    dir,

    /** 读取当前持锁者（若正在初始化则短暂等待） */
    owner() {
      for (let i = 0; i < 20; i++) {
        const pid = readOwner(dir);
        if (pid !== null) return pid;
        // 目录已建但 pid 还没写进去 → 对方正在初始化，等一下再读
        try { if (fs.existsSync(dir)) { sleepSync(50); continue; } } catch {}
        return null;
      }
      return null;
    },

    /** 尝试获得锁；返回 true 表示获得 */
    claim() {
      try {
        fs.mkdirSync(dir);
        fs.writeFileSync(path.join(dir, 'pid'), String(process.pid));
        held = true;
        return true;
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
      }

      const owner = this.owner();
      if (owner && owner !== process.pid && pidAlive(owner)) return false;

      // 持锁者已消失 → 抢占
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
      try {
        fs.mkdirSync(dir);
        fs.writeFileSync(path.join(dir, 'pid'), String(process.pid));
        held = true;
        return true;
      } catch {
        return false;
      }
    },

    release() {
      if (!held) return;
      held = false;
      try {
        const pid = readOwner(dir);
        if (pid === process.pid) fs.rmSync(dir, { recursive: true, force: true });
      } catch {}
    },

    get held() { return held; },
  };
}

/** 同步 sleep（仅用于持锁初始化这种极端短窗口） */
function sleepSync(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) { /* spin briefly */ }
}
