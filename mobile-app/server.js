// Maximo Mobile dev server.
// - Serves the app from ./public
// - Proxies /proxy/* to the Maximo server named in the X-Maximo-Base header,
//   so the browser does not hit Maximo's CORS rules during development.
// No dependencies: needs Node 18+ (built-in fetch).

import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT || 8080);
const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
// Optional comma-separated allow list of Maximo hosts, e.g. "maximo.acme.com,mas.acme.com"
const ALLOWED = (process.env.MAXIMO_ALLOWED_HOSTS || '')
  .split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const FORWARD_HEADERS = [
  'accept', 'content-type', 'apikey', 'maxauth', 'authorization',
  'x-method-override', 'properties', 'patchtype', 'x-public-uri',
];

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function proxy(req, res) {
  const base = req.headers['x-maximo-base'];
  let target;
  try {
    target = new URL(base);
    if (!/^https?:$/.test(target.protocol)) throw new Error('bad protocol');
  } catch {
    res.writeHead(400, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ Error: { message: 'Missing or invalid X-Maximo-Base header' } }));
  }
  if (ALLOWED.length && !ALLOWED.includes(target.hostname.toLowerCase())) {
    res.writeHead(403, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ Error: { message: `Host ${target.hostname} is not allowed` } }));
  }

  const rest = req.url.replace(/^\/proxy/, '');
  const url = target.origin + target.pathname.replace(/\/$/, '') + rest;
  const headers = {};
  for (const h of FORWARD_HEADERS) if (req.headers[h]) headers[h] = req.headers[h];

  try {
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await readBody(req);
    const upstream = await fetch(url, { method: req.method, headers, body, redirect: 'manual' });
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.writeHead(upstream.status, {
      'content-type': upstream.headers.get('content-type') || 'application/json',
    });
    res.end(buf);
  } catch (err) {
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ Error: { message: `Could not reach Maximo: ${err.cause?.message || err.message}` } }));
  }
}

async function serveStatic(req, res) {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/') path = '/index.html';
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end();
  }
  try {
    const s = await stat(file);
    if (!s.isFile()) throw new Error('not a file');
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
  }
}

http.createServer((req, res) => {
  if (req.url === '/proxy/ping') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end('{"ok":true}');
  }
  if (req.url.startsWith('/proxy/')) return proxy(req, res);
  return serveStatic(req, res);
}).listen(PORT, () => {
  console.log(`Maximo Mobile running at http://localhost:${PORT}`);
});
