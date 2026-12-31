// Both versions on one local address, as Cloudflare's routes give them: /folio and /folio/* to its Worker, /folio-dev and
// /folio-dev/* to dev's. For the tests, and to try dev by hand (with your own login; no keys, so no new quotes):
//   node tools/local.mjs [port]
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { handle, BASE, PAGES_ORIGIN } from '../worker/site.js';
import { dev, DEV } from '../worker/dev.js';

const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// A file of a site/ folder, as its host answers it: without the local data (site/data/), which is never published.
function published(folder, path, login) {
  path = decodeURIComponent(path === '/' ? '/index.html' : path);
  if (login && path === '/js/config.js') return new Response(`export const LOGIN = ${JSON.stringify(login)};`, { headers: { 'Content-Type': TYPE['.js'] } });
  const file = join(folder, path);
  if (path.includes('..') || path.startsWith('/data/') || !existsSync(file) || !statSync(file).isFile()) return new Response('', { status: 404 });
  return new Response(readFileSync(file), { headers: { 'Content-Type': TYPE[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' } });
}

// folio and folioDev: the site/ folder of each version. login: a fictional one, in place of config.js's. env and deps: as
// the Worker of /folio takes them; dev asks it for the API. mercado: { env, deps }, what dev itself needs for the closing prices. before(path): an answer put in place of the real one, or the promise of one, for the
// tests of what fails.
export async function serve({ port = 0, folio = 'site', folioDev = 'site', login, env = {}, deps = {}, mercado = {}, before = () => null } = {}) {
  const direct = globalThis.fetch, pages = PAGES_ORIGIN + BASE;
  globalThis.fetch = async (url, init) => (String(url).startsWith(pages) ? published(folio, new URL(url).pathname.slice(BASE.length), login) : direct(url, init));
  const own = { FOLIO: { fetch: (request) => handle(request, env, deps) }, ASSETS: { fetch: async (request) => published(folioDev, new URL(request.url).pathname, login) } };
  const server = createServer(async (q, r) => {
    const body = [];
    for await (const part of q) body.push(part);
    const request = new Request(`http://${q.headers.host}${q.url}`, { method: q.method, headers: q.headers, body: body.length ? Buffer.concat(body) : undefined });
    const path = new URL(request.url).pathname, toDev = path === DEV || path.startsWith(DEV + '/');
    const a = await before(path) || await (toDev ? dev(request, { ...mercado.env, ...own }, mercado.deps) : handle(request, env, deps));
    r.writeHead(a.status, Object.fromEntries(a.headers));
    r.end(q.method === 'HEAD' ? undefined : Buffer.from(await a.arrayBuffer()));
  });
  await new Promise((ok, no) => { server.on('error', no); server.listen(port, '127.0.0.1', ok); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  return { origin, folio: `${origin}${BASE}/`, dev: `${origin}${DEV}/`, close: () => { server.closeAllConnections(); server.close(); globalThis.fetch = direct; } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await serve({ port: Number(process.argv[2] || 8767) });
  console.log(`dev    ${s.dev}\nfolio  ${s.folio}\nCtrl+C stops both.`);
}
