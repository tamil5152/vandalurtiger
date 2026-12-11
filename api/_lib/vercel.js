// Adapter: turns a handler from handlers.js into a Vercel (Node) serverless function.
import { getDeps } from './handlers.js';

export function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  return (typeof fwd === 'string' ? fwd.split(',')[0].trim() : req.socket?.remoteAddress) || 'unknown';
}

export function wrap(handle, { cache = false } = {}) {
  return async function handler(req, res) {
    try {
      const out = await handle({ method: req.method, body: req.body, query: req.query ?? {}, ip: clientIp(req) }, getDeps());
      res.setHeader('Cache-Control', cache && !req.query?.player ? 's-maxage=5, stale-while-revalidate=30' : 'no-store');
      res.status(out.status).json(out.body);
    } catch (err) {
      console.error('api error', err);
      res.status(500).json({ ok: false, error: 'Server error' });
    }
  };
}
