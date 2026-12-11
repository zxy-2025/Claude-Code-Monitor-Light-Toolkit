/**
 * CodexZH mock Statsig 服务（生产版）
 *
 * 目的：让 Codex 原生拿到 enable_i18n=true 的 Statsig 配置，
 *      从而"启动即中文"——零注入、零闪屏、零重载、无需杀进程。
 *
 * 原理：
 *   - 界面语言由 react-intl Provider 决定，开关是 Statsig layer "72216192" 的
 *     参数 enable_i18n（Provider 侧默认值 false）。
 *   - 本机无法访问 https://ab.chatgpt.com/v1（DNS 被污染 → 199.96.61.1，443 不通），
 *     Statsig 初始化挂起 ~30s 才超时 → 界面卡 spinner，最终英文。
 *   - Chromium 的 --host-resolver-rules 可把该域名指向本机：
 *         --host-resolver-rules="MAP ab.chatgpt.com 127.0.0.1"
 *     本服务在 443 端口用自签证书应答 /v1/initialize，返回带 enable_i18n=true 的
 *     evaluations。Codex 的 Statsig SDK 走正常网络路径，秒级完成初始化并判定中文。
 *
 * 响应格式要点（源码实测）：
 *   - setValues() 用 _typedJsonParse(body, "has_updates") → 必须含 has_updates:true
 *   - 还必须含 time（且不早于上次 lcut）
 *   - layer_configs[name] 直接就是 layer evaluation 结构：
 *       { value: { <param>: <val> }, rule_id, group_name }
 *     Provider 通过 D.get("enable_i18n") / D.__value.enable_i18n 读取。
 *
 * 只处理 ab.chatgpt.com（由 host-resolver-rules 精确映射），不影响其他域名。
 */
import https from 'node:https';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const TLS_PORT = Number(process.env.CODEXZH_TLS_PORT || 443);
const HTTP_PORT = Number(process.env.CODEXZH_HTTP_PORT || 9444);
const TARGET_LAYER = '72216192';
const LOG_FILE = process.env.CODEXZH_LOG || path.join(DIR, 'mock-statsig.log');

function log(...a) {
  const line = new Date().toISOString() + ' ' + a.join(' ') + '\n';
  try { fs.appendFileSync(LOG_FILE, line); } catch {}
  console.log(line.trim());
}

function buildEvaluations() {
  return {
    has_updates: true,
    time: Date.now(),
    response_format: 'v1',
    layer_configs: {
      [TARGET_LAYER]: {
        value: { enable_i18n: true, locale_source: 'IDE' },
        rule_id: 'codexzh-local',
        group_name: null,
      },
    },
    dynamic_configs: {},
    feature_gates: {},
    param_stores: {},
    exposures: {},
    has_property_writes: false,
    user: null,
    sdk_flags: {},
  };
}

function handle(req, res, scheme) {
  const cors = {
    'Access-Control-Allow-Origin': req.headers.origin || '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Max-Age': '86400',
  };

  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }

  const full = new URL(req.url, `${scheme}://ab.chatgpt.com`);
  const p = full.pathname;
  log(`${scheme} ${req.method} ${p} q=${full.search.slice(0, 120)}`);

  // Statsig v4 SDK posts to /v1/curinitialize (older builds use /v1/initialize).
  // Match any /v1/...initialize path so the mock keeps working across SDK versions.
  if (p.endsWith('initialize')) {
    const body = JSON.stringify(buildEvaluations());
    res.writeHead(200, {
      ...cors,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body),
    });
    return res.end(body);
  }

  if (p.endsWith('rgstr') || p.endsWith('events') || p.endsWith('exposures')) {
    res.writeHead(202, cors);
    return res.end('{}');
  }

  res.writeHead(404, cors);
  res.end('{}');
}

const key = fs.readFileSync(path.join(DIR, 'key.pem'));
const cert = fs.readFileSync(path.join(DIR, 'cert.pem'));

https.createServer({ key, cert }, (req, res) => handle(req, res, 'https'))
  .on('error', (e) => log('TLS server error:', e.code, e.message))
  .listen(TLS_PORT, '0.0.0.0', () => log(`mock statsig (https) on 0.0.0.0:${TLS_PORT}`));

http.createServer((req, res) => handle(req, res, 'http'))
  .on('error', (e) => log('HTTP server error:', e.code, e.message))
  .listen(HTTP_PORT, '127.0.0.1', () => log(`mock statsig (http) on 127.0.0.1:${HTTP_PORT}`));
