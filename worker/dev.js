// The server of the dev version, antoniotorres.eu/folio-dev, beside /folio on the same address. The pages are this Worker's
// own files (binding ASSETS, the folder site/); the API is asked of the Worker of /folio (binding FOLIO), so that dev has no
// keys and a quote is paid for once. On the way out it puts in the name "Folio dev", the address and the script that keeps
// dev's data apart (site/js/separar.js), so that the pages in site/ stay as they are in main. wrangler.jsonc publishes it.
import { BASE, SEGURANCA } from './site.js';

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

const reply = (status, text, headers = {}) => new Response(text + '\n', { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...headers } });

// The API of /folio, for what the page asks. Publishing the reference data (PUT) is done at /folio alone.
function api(request, env, path, url) {
  if (request.method !== 'POST') return reply(405, 'Only POST', { Allow: 'POST' });
  if (!env.FOLIO) return new Response(JSON.stringify({ ok: false, erro: 'config' }), { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  return env.FOLIO.fetch(new Request(url.origin + BASE + path + url.search, request));
}

export async function dev(request, env) {
  const url = new URL(request.url), path = url.pathname.slice(DEV.length);
  if (url.pathname === DEV) return new Response(null, { status: 301, headers: { Location: url.origin + DEV + '/' + url.search } });
  if (!url.pathname.startsWith(DEV + '/')) return reply(404, 'Not found');
  if (/^\/api(\/|$)/.test(path)) return api(request, env, path, url);
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'Only GET and HEAD', { Allow: 'GET, HEAD' });

  const file = await env.ASSETS.fetch(new Request(url.origin + path, { headers: request.headers }));
  // Cloudflare gives the page at /index.html, /index and // too. There it would go out without its changes, and so with the
  // data of /folio: any page but the one at / is sent there.
  if (path !== '/' && file.ok && /^text\/html/i.test(file.headers.get('Content-Type') || '')) return new Response(null, { status: 302, headers: { Location: url.origin + DEV + '/' + url.search } });
  const out = new Headers(file.headers), to = out.get('Location');
  for (const [k, v] of Object.entries(SEGURANCA)) out.set(k, v);
  out.set('X-Robots-Tag', 'noindex'); // the one to be found is /folio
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

// Once a week (wrangler.jsonc) dev asks Cloudflare to publish it again, which reads the accounts of the companies anew
// (npm run build). The address is the secret DEPLOY_HOOK; any other host is refused. A failure shows in Cloudflare's list
// of past events, and the page itself says when its accounts are old.
export const HOOKS = 'https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/';
export async function renova(env, go = (...a) => fetch(...a)) {
  if (!String(env.DEPLOY_HOOK || '').startsWith(HOOKS)) throw new Error('DEPLOY_HOOK is not set');
  const r = await go(env.DEPLOY_HOOK, { method: 'POST' });
  if (!r.ok) throw new Error('the publication was refused: ' + r.status);
}

export default { fetch: (request, env) => dev(request, env), scheduled: (controller, env, ctx) => ctx.waitUntil(renova(env)) };
