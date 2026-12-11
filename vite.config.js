import { defineConfig } from 'vite';
import { route, getDeps } from './api/_lib/handlers.js';

/**
 * Serves /api/* locally (npm run dev / preview / e2e tests) with the same handlers Vercel runs in production,
 * backed by an in-memory store. On Vercel the real functions in /api are used instead.
 */
function localApi() {
  const deps = getDeps({}); // no env: in-memory store + dev-only secret
  const middleware = async (req, res, next) => {
    const url = new URL(req.url, 'http://local');
    if (!url.pathname.startsWith('/api/')) return next();
    let body;
    if (req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      try { body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { body = null; }
    }
    const out = await route(url.pathname, { method: req.method, body, query: Object.fromEntries(url.searchParams), ip: req.socket.remoteAddress ?? 'local' }, deps);
    res.statusCode = out.status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(out.body));
  };
  return {
    name: 'local-api',
    configureServer(s) { s.middlewares.use(middleware); },
    configurePreviewServer(s) { s.middlewares.use(middleware); },
  };
}

export default defineConfig({
  plugins: [localApi()],
  build: { outDir: 'dist', sourcemap: false },
  test: { include: ['tests/**/*.test.js'], environment: 'node' },
});
