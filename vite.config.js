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

/**
 * SEO: knows the public site address (VITE_SITE_URL, or Vercel's production URL at build time) and adds the
 * canonical link, Open Graph/Twitter image and url, plus sitemap.xml and robots.txt. Locally it adds nothing absolute.
 */
function seo() {
  const raw = process.env.VITE_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
  const site = raw.replace(/\/+$/, '').replace(/^["']|["']$/g, '');
  return {
    name: 'seo',
    transformIndexHtml(html) {
      const tags = site
        ? `<link rel="canonical" href="${site}/" />\n  <meta property="og:url" content="${site}/" />\n  <meta property="og:image" content="${site}/og.png" />\n  <meta name="twitter:image" content="${site}/og.png" />`
        : '';
      return html.replace('<!--SEO_ABSOLUTE-->', tags);
    },
    generateBundle() {
      if (!site) return;
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${site}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n</urlset>\n` });
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${site}/sitemap.xml\n` });
    },
  };
}

export default defineConfig({
  plugins: [localApi(), seo()],
  build: { outDir: 'dist', sourcemap: false },
  test: { include: ['tests/**/*.test.js'], environment: 'node' },
});
