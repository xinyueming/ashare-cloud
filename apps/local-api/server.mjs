/**
 * Local development API. It exposes the same shape the cloud Edge Function
 * exposes, using the same core service and a JSON state file.
 *
 * Production uses Supabase; this server is only for local development and
 * offline verification.
 */
import { createServer } from 'node:http';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAShareService } from '../../packages/core/src/service.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const PORT = Number(process.env.PORT) || 8787;
const STATE_FILE = process.env.ASHARE_STATE_FILE || join(ROOT, 'data', 'state.json');

async function loadDotEnv() {
  try {
    const text = await readFile(join(ROOT, '.env'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!match || process.env[match[1]] != null) continue;
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  } catch {
    // .env is optional.
  }
}

await loadDotEnv();

class JsonFileStore {
  async load() {
    try {
      return JSON.parse(await readFile(STATE_FILE, 'utf8'));
    } catch (error) {
      if (error && error.code === 'ENOENT') return null;
      throw error;
    }
  }

  async save(state) {
    await mkdir(dirname(STATE_FILE), { recursive: true });
    const temporary = `${STATE_FILE}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temporary, JSON.stringify(state, null, 2), 'utf8');
    await rename(temporary, STATE_FILE);
  }
}

const service = createAShareService({ store: new JsonFileStore() });

function cors(response) {
  response.setHeader('access-control-allow-origin', '*');
  response.setHeader('access-control-allow-headers', 'content-type, authorization');
  response.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
}

function send(response, status, payload) {
  const body = JSON.stringify(payload);
  cors(response);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  });
  response.end(body);
}

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) throw Object.assign(new Error('请求体过大'), { status: 413 });
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('请求体不是合法 JSON'), { status: 400 });
  }
}

const server = createServer(async (request, response) => {
  if (request.method === 'OPTIONS') {
    cors(response);
    response.writeHead(204).end();
    return;
  }
  const url = new URL(request.url || '/', 'http://localhost');
  try {
    if (url.pathname === '/api/state' && request.method === 'GET') {
      return send(response, 200, { ok: true, view: await service.getView() });
    }
    if (url.pathname === '/api/stock' && request.method === 'GET') {
      const detail = await service.getStock(url.searchParams.get('code'));
      return detail
        ? send(response, 200, { ok: true, detail })
        : send(response, 404, { ok: false, error: '股票不存在' });
    }
    if (url.pathname === '/api/action' && request.method === 'POST') {
      const result = await service.runAction(await readBody(request));
      return send(response, result.ok ? 200 : 400, result);
    }
    if (url.pathname === '/api/health' && request.method === 'GET') {
      return send(response, 200, await service.health());
    }
    if (url.pathname === '/api/tick' && request.method === 'POST') {
      const monitor = await service.tickIfDue();
      const review = await service.tickReviewIfDue();
      return send(response, 200, { ok: true, result: { monitor, review } });
    }
    return send(response, 404, { ok: false, error: 'not-found' });
  } catch (error) {
    console.warn('[local-api] failed:', error && error.message);
    return send(response, error?.status || 500, { ok: false, error: error?.message || '服务异常' });
  }
});

await service.ensureState();

if (process.env.ASHARE_LOCAL_SCHEDULER !== '0') {
  setInterval(() => {
    service.tickIfDue()
      .then(() => service.tickReviewIfDue())
      .catch((error) => console.warn('[local-api] tick failed:', error && error.message));
  }, 15_000);
}

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[local-api] http://127.0.0.1:${PORT} · state=${STATE_FILE}`);
});
