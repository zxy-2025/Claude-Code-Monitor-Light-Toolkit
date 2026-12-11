/**
 * 计算自签证书的 SPKI 白名单（Chromium --ignore-certificate-errors-spki-list）
 *
 * 用法：node spki.mjs <key.pem>
 * 输出：base64(SHA256(DER SubjectPublicKeyInfo))
 *
 * 为什么需要它：
 *   --ignore-certificate-errors-spki-list 里放的是"公钥的哈希"，
 *   必须与 mock server 实际使用的私钥严格对应。换机器部署时如果证书/
*   私钥不匹配，Chromium 会拒绝该证书，host-resolver-rules 映射静默失效，
 *   表现为"装好了但界面仍是英文"。
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const keyPath = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), 'key.pem');

try {
  const key = crypto.createPublicKey(fs.readFileSync(keyPath));
  const der = key.export({ type: 'spki', format: 'der' });
  process.stdout.write(crypto.createHash('sha256').update(der).digest('base64'));
} catch (e) {
  process.stderr.write(String(e && e.message ? e.message : e));
  process.exit(1);
}
