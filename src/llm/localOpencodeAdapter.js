import { createSemaphore } from '../services/backpressure.js';

// Adaptador do opencode (servidor local headless: `opencode serve --port 4096`).
// Mantém uma sessão por sessionKey e serializa turnos por cliente.
const semaforoGlobal = createSemaphore(Number(process.env.LLM_MAX_CONCURRENT || 2));

function base64(str) { return Buffer.from(str, 'utf8').toString('base64'); }

export function resolverModel(model) {
  if (!model) return null;
  if (typeof model !== 'string') return model;
  const [providerID, ...resto] = model.split('/');
  const modelID = resto.join('/');
  return modelID ? { providerID, modelID } : null;
}

export function createLocalOpencodeAdapter(overrides = {}) {
  const { url, password, username, model, timeoutMs } = {
    url: process.env.OPENCODE_URL || 'http://127.0.0.1:4096',
    password: process.env.OPENCODE_SERVER_PASSWORD || '',
    username: process.env.OPENCODE_SERVER_USERNAME || 'opencode',
    model: process.env.OPENCODE_MODEL || 'opencode/big-pickle',
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS || 120000),
    ...overrides,
  };

  const base = url.replace(/\/+$/, '');
  const headers = { 'Content-Type': 'application/json' };
  if (password) headers.Authorization = `Basic ${base64(`${username}:${password}`)}`;
  const modelObj = resolverModel(model);
  const sessions = new Map();
  const MAX_SESSOES = 300;

  async function request(path, { method = 'GET', body } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: controller.signal });
    } catch (err) {
      if (controller.signal.aborted) {
        const e = new Error(`opencode server não respondeu em ${timeoutMs}ms`);
        e.code = 'LLM_TIMEOUT';
        throw e;
      }
      throw new Error(`Falha ao falar com opencode em ${base}: ${err.message}`);
    } finally { clearTimeout(timer); }
    if (res.status < 200 || res.status >= 300) {
      const text = await res.text();
      throw new Error(`opencode HTTP ${res.status}: ${text.slice(0, 300)}`);
    }
    return res.json();
  }

  function podarSessoes() {
    if (sessions.size <= MAX_SESSOES) return;
    const agora = Date.now();
    for (const [k, e] of [...sessions.entries()]) {
      if (sessions.size <= MAX_SESSOES) break;
      if (agora - (e.lastUsed || 0) > 24 * 3600000) sessions.delete(k);
    }
    if (sessions.size <= MAX_SESSOES) return;
    const maisAntigas = [...sessions.entries()].sort((a, b) => (a[1].lastUsed || 0) - (b[1].lastUsed || 0));
    for (const [k] of maisAntigas) { if (sessions.size <= 200) break; sessions.delete(k); }
  }

  function runLocked(sessionKey, fn) {
    const entry = sessions.get(sessionKey) || { tail: Promise.resolve() };
    sessions.set(sessionKey, entry);
    const run = entry.tail.catch(() => {}).then(fn);
    entry.tail = run;
    return run;
  }

  function extractReply(parts) {
    let reply = '';
    for (const part of parts || []) {
      if (part?.type === 'text' && part.text && part.text.trim()) reply = part.text;
    }
    return reply.trim();
  }

  return {
    async health() { const data = await request('/global/health'); return { healthy: data.healthy === true, version: data.version }; },
    async ensureSession(sessionKey) {
      if (!sessions.has(sessionKey)) {
        podarSessoes();
        const session = await request('/session', { method: 'POST', body: { title: `wa-agent:${sessionKey}` } });
        sessions.set(sessionKey, { id: session.id, tail: Promise.resolve(), lastUsed: Date.now() });
      }
      const entry = sessions.get(sessionKey); entry.lastUsed = Date.now(); return entry.id;
    },
    async runTurn({ sessionKey, system, text }) {
      const id = await this.ensureSession(sessionKey);
      return runLocked(sessionKey, async () => {
        try {
          return await semaforoGlobal.run(async () => {
            const data = await request(`/session/${id}/message`, { method: 'POST', body: { parts: [{ type: 'text', text }], system, ...(modelObj ? { model: modelObj } : {}) } });
            return extractReply(data.parts);
          });
        } catch (err) { if (err?.code === 'LLM_TIMEOUT') this.clearSession(sessionKey); throw err; }
      });
    },
    async complete({ system, text, title = 'wa-agent:aux' }) {
      const session = await request('/session', { method: 'POST', body: { title } });
      try {
        return await semaforoGlobal.run(async () => {
          const data = await request(`/session/${session.id}/message`, { method: 'POST', body: { parts: [{ type: 'text', text }], system, ...(modelObj ? { model: modelObj } : {}) } });
          return extractReply(data.parts);
        });
      } finally { await request(`/session/${session.id}`, { method: 'DELETE' }).catch(() => {}); }
    },
    clearSession(sessionKey) { sessions.delete(sessionKey); },
  };
}
