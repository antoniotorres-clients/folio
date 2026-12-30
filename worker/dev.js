// The server of the dev version, antoniotorres.eu/folio-dev, beside /folio on the same address. The pages are this Worker's
// own files (binding ASSETS, the folder site/); the API is that of site.js, unchanged. On the way out it puts in the name
// "Folio dev", the address and the script that keeps dev's data apart (site/js/separar.js), so that the pages in site/
// stay as they are in main.
import { handle, BASE, SEGURANCA } from './site.js';

export const DEV = '/folio-dev';

// The page that only dev has: its group in the menu, before Dados, and its place. site/index.html stays as it is in main.
const MENU = `<div class="grp" data-acoes><p class="gl" id="g5">Estudar</p><ul aria-labelledby="g5">
        <li><a class="nl" href="#empresas">Empresas</a></li></ul></div>
      `;
const PAGINA = `<section class="pane" id="empresas" aria-labelledby="h-empresas" tabindex="-1" hidden><header class="phead"><h1 id="h-empresas">Empresas</h1><p class="intro">Uma empresa pelas contas que entregou ao regulador: o que vende, o que ganha e o que o preço já pede.</p><a class="ftl" href="#calculos/empresas">Como se calcula</a><a class="ftl fmais" href="#empresas/mais">Ir para a informação complementar</a></header><div class="pb"></div></section>
    `;

// What changes in each file, on its way out. A change that no longer fits stops the file (500): the page never goes out
// half marked, and tests/dev.test.mjs says it before that.
const CHANGES = {
  '/': [
    [/<title>Folio</, '<title>Folio dev<'],
    [/(<a class="brand"[^>]*>)Folio</g, '$1Folio dev<'],
    [/(id="gateName">)Folio</, '$1Folio dev<'],
    [/antoniotorres\.eu\/folio(?=[/<])/g, 'antoniotorres.eu' + DEV],
    ['<div class="grp tools">', MENU + '<div class="grp tools">'],
    ['<section class="pane" id="dados"', PAGINA + '<section class="pane" id="dados"'],
    ['<script id="address">', '<script src="js/separar.js"></script>\n<script id="address">'],
    ['<script type="module" src="js/main.js"></script>', ''], // separar.js starts it
  ],
  '/js/main.js': [[/' · Folio'/g, "' · Folio dev'"]],
  // A backup of dev opens in /folio too: its name says where it came from.
  '/js/definicoes.js': [["'folio-copia-'", "'folio-copia-dev-'"]],
  '/manifest.webmanifest': [[/": "Folio"/g, '": "Folio dev"'], [`"${BASE}/"`, `"${DEV}/"`]],
};

// Dev reads the quotes that /folio already asked for, and writes only under its own address.
const mine = (key) => new Request(key.url.replace(BASE + '/api/', DEV + '/api/'));
const apart = (cache) => cache && {
  match: async (key) => (await cache.match(mine(key))) || cache.match(key),
  put: (key, answer) => cache.put(mine(key), answer),
};
const reply = (status, text, headers = {}) => new Response(text + '\n', { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...headers } });

export async function dev(request, env, deps = {}) {
  const url = new URL(request.url), path = url.pathname.slice(DEV.length);
  if (url.pathname === DEV) return new Response(null, { status: 301, headers: { Location: url.origin + DEV + '/' + url.search } });
  if (!url.pathname.startsWith(DEV + '/')) return reply(404, 'Not found');
  if (/^\/api(\/|$)/.test(path)) return handle(new Request(url.origin + BASE + path + url.search, request), env, { ...deps, cache: apart(deps.cache) });
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'Only GET and HEAD', { Allow: 'GET, HEAD' });

  const file = await env.ASSETS.fetch(new Request(url.origin + path, { headers: request.headers }));
  const out = new Headers(file.headers), to = out.get('Location');
  for (const [k, v] of Object.entries(SEGURANCA)) out.set(k, v);
  if (to && to.startsWith('/')) out.set('Location', DEV + to);
  if (!CHANGES[path] || !file.ok) return new Response(file.body, { status: file.status, headers: out });

  let text = await file.text();
  for (const [from, into] of CHANGES[path]) {
    const next = text.replace(from, into);
    if (next === text) return reply(500, `Dev: ${path} changed and "${into}" no longer fits in it (worker/dev.js)`);
    text = next;
  }
  out.delete('ETag'); out.delete('Content-Length'); // those of the file before the changes
  return new Response(text, { status: file.status, headers: out });
}

export default { fetch: (request, env) => dev(request, env, { cache: typeof caches !== 'undefined' ? caches.default : null }) };
