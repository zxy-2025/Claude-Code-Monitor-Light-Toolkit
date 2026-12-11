/**
 * CodexZH mock 健康检查
 *
 * 直接走 https://127.0.0.1/v1/initialize 并忽略自签证书，
 * 校验响应体里是否包含目标 layer（72216192）。
 * 由 Launch-CodexZH.ps1 调用，返回码 0 = 健康，1 = 不健康。
 */
import https from 'node:https';

const layer = '72216192';
const timeout = Number(process.env.CODEXZH_HEALTH_TIMEOUT || 2500);

const req = https.request(
  {
    host: '127.0.0.1',
    port: 443,
    path: '/v1/curinitialize',
    method: 'POST',
    rejectUnauthorized: false,
    servername: 'ab.chatgpt.com',
    timeout,
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': 2,
    },
  },
  (res) => {
    let body = '';
    res.on('data', (c) => (body += c));
    res.on('end', () => {
      const ok = body.includes(layer);
      console.log(ok ? 'OK' : 'BAD');
      process.exit(ok ? 0 : 1);
    });
  }
);

req.on('error', () => {
  console.log('ERR');
  process.exit(1);
});

req.on('timeout', () => {
  req.destroy();
});

req.write('{}');
req.end();
