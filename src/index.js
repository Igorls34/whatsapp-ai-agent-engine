import 'dotenv/config';
import http from 'node:http';
import { createRequire } from 'node:module';
import { loadEnv } from './config.js';
import { createLocalOpencodeAdapter } from './llm/localOpencodeAdapter.js';
import { createAgentEngine } from './engine.js';

const config = loadEnv();
const adapter = createLocalOpencodeAdapter({
  url: config.opencodeUrl,
  password: config.opencodePassword,
  username: config.opencodeUsername,
  model: config.opencodeModel,
});
const engine = createAgentEngine({ adapter });
const require = createRequire(import.meta.url);
const { version: APP_VERSION } = require('../package.json');

function send(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
  res.end(body);
}

async function readJson(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,Authorization' });
    return res.end();
  }
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/health') {
      const h = await adapter.health().catch((e) => ({ healthy: false, error: e.message }));
      return send(res, 200, { ok: true, service: 'whatsapp-ai-agent-engine', versao: APP_VERSION, provider: 'opencode', ...h });
    }
    if (req.method === 'POST' && url.pathname === '/v1/respond') {
      const body = await readJson(req);
      const result = await engine.respond(body);
      return send(res, 200, { ok: true, ...result });
    }
    if (req.method === 'POST' && url.pathname === '/v1/summarize') {
      const body = await readJson(req);
      const resumo = await engine.summarize(body);
      return send(res, 200, { ok: true, resumo });
    }
    return send(res, 404, { ok: false, erro: 'not_found' });
  } catch (err) {
    console.error('[agent-engine] erro:', err.message);
    return send(res, 500, { ok: false, erro: err.message });
  }
});

server.listen(config.port, config.host, () => {
  console.log(`[agent-engine] ouvindo em http://${config.host}:${config.port}`);
});
