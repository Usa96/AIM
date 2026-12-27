// Local run: the real server code and the built or live app on one port. Reads .env.local.
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { createServer as vite } from 'vite';
import app from '../api/app.js';

const port = Number(process.env.PORT || 5173);
const v = await vite({ server: { middlewareMode: true }, appType: 'spa' });
createServer(async (req, res) => {
  if (!req.url.startsWith('/api/')) return v.middlewares(req, res);
  const body = req.method === 'POST' ? Readable.toWeb(req) : undefined;
  const r = await app.fetch(new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers: req.headers, body, duplex: 'half' }));
  res.statusCode = r.status;
  r.headers.forEach((x, k) => k !== 'set-cookie' && res.setHeader(k, x));
  if (r.headers.getSetCookie().length) res.setHeader('set-cookie', r.headers.getSetCookie());
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, () => console.log(`http://localhost:${port}`));
