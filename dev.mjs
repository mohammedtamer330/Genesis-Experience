// Local server: static files from public/ plus the API.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import handle from './lib/server.js';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
export const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (pathname === '/api') return handle(req, res);
  let p = normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  if (p === '/') p = '/index.html';
  else if (p === '/admin' || p === '/stage') p += '/index.html';
  try {
    const data = await readFile(join(import.meta.dirname, 'public', p));
    res.setHeader('content-type', types[extname(p)] || 'application/octet-stream');
    res.end(data);
  } catch {
    res.statusCode = 404;
    res.end('Not found');
  }
});
if (process.argv[1]?.endsWith('dev.mjs')) server.listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
