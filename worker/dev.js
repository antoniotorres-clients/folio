// The server of the dev version, antoniotorres.eu/folio-dev, beside /folio on the same address. The pages are this Worker's
// own files (binding ASSETS, the folder site/); the API is asked of the Worker of /folio (binding FOLIO), so that a quote is
// paid for once. Only the closing prices of the American companies are dev's own (MERCADO below). On the way out it puts in the name "Folio dev", the address and the script that keeps
// dev's data apart (site/js/separar.js), so that the pages in site/ stay as they are in main. wrangler.jsonc publishes it.
import { BASE, SEGURANCA, acesso } from './site.js';

export const DEV = '/folio-dev';

// The pages that only dev has: their group in the menu, before Dados, and their places. site/index.html stays as it is in main.
const MENU = `<div class="grp" data-acoes><p class="gl" id="g5">Estudar</p><ul aria-labelledby="g5">
        <li><a class="nl" href="#aprender">Aprender</a></li>
        <li><a class="nl" href="#descobrir">Descobrir</a></li>
        <li><a class="nl" href="#mapa">Mapa</a></li>
        <li><a class="nl" href="#empresas">Empresas</a></li>
        <li><a class="nl" href="#radar">Radar de Fundos</a></li>
        <li><a class="nl" href="#glossario">Glossário</a></li></ul></div>
      `;
const PAGINA = `<section class="pane" id="aprender" aria-labelledby="h-aprender" tabindex="-1" hidden><header class="phead"><h1 id="h-aprender">Aprender</h1><p class="intro">Cinco passos para estudar uma empresa com calma, uma de cada vez.</p></header><div class="pb"></div></section>
    <section class="pane" id="descobrir" aria-labelledby="h-descobrir" tabindex="-1" hidden><header class="phead"><h1 id="h-descobrir">Descobrir</h1><p class="intro">As maiores empresas dos EUA, filtradas e ordenadas pelo que mais te importa nas contas.</p><a class="ftl" href="#calculos/descobrir">Como se calcula</a><a class="ftl fmais" href="#descobrir/mais">Ir para a informação complementar</a></header><div class="pb"></div></section>
    <section class="pane" id="mapa" aria-labelledby="h-mapa" tabindex="-1" hidden><header class="phead"><h1 id="h-mapa">Mapa</h1><p class="intro">As maiores empresas dos EUA de uma só vez: o tamanho é o que valem na bolsa, a cor é quanto subiram ou desceram.</p><a class="ftl" href="#calculos/mapa">Como se calcula</a><a class="ftl fmais" href="#mapa/mais">Ir para a informação complementar</a></header><div class="pb"></div></section>
    <section class="pane" id="empresas" aria-labelledby="h-empresas" tabindex="-1" hidden><header class="phead"><h1 id="h-empresas">Empresas</h1><p class="intro">Uma empresa pelas contas que entregou ao regulador: o que vende, o que ganha e o que o preço já pede.</p><a class="ftl" href="#calculos/empresas">Como se calcula</a><a class="ftl fmais" href="#empresas/mais">Ir para a informação complementar</a></header><div class="pb"></div></section>
    <section class="pane" id="radar" aria-labelledby="h-radar" tabindex="-1" hidden><header class="phead"><h1 id="h-radar">Radar de Fundos</h1><p class="intro">O que alguns fundos conhecidos têm em ações dos EUA, e o que compraram e venderam no último trimestre que declararam.</p></header><div class="pb"></div></section>
    <section class="pane" id="glossario" aria-labelledby="h-glossario" tabindex="-1" hidden><header class="phead"><h1 id="h-glossario">Glossário</h1><p class="intro">As palavras das contas, da bolsa e da tua carteira, sem complicar, com o termo que os relatórios em inglês usam.</p></header><div class="pb"></div></section>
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

// The closing prices of the page Empresas (site/js/cotacoes.js): every American share on one day, or the list of splits, as the
// source gives them. Its free plan is for personal use only, so the secret FOLIO_ACESSOS of dev has the owner's login alone.
// The key (secret MASSIVE_KEY) goes in a header and never in an address or an answer. The body goes through unread: opening
// it would take longer than the free plan of Cloudflare gives.
export const MERCADO = '/api/mercado', MASSIVE = 'https://api.massive.com';
export const SOURCES = ['api.massive.com'];
const H6 = 21600, D30 = 2592000; // seconds in Cloudflare's cache: what may still change, and a day that is over
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const json = (status, o, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });

// What a request may ask for, and nothing else: { id, path, ttl }, or null.
export function alvo(o, now) {
  const hoje = iso(now);
  if (!o || typeof o !== 'object') return null;
  if (o.desdobramentos === true) return { id: 'desdobramentos-' + hoje, path: `/stocks/v1/splits?execution_date.gte=${iso(now - 600 * 864e5)}&limit=5000`, ttl: H6 };
  const d = o.dia;
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d)) || iso(Date.parse(d)) !== d) return null;
  if (d >= hoje || d < iso(now - 400 * 864e5) || new Date(d).getUTCDay() % 6 === 0) return null;
  return { id: d, path: `/v2/aggs/grouped/locale/us/market/stocks/${d}?adjusted=false`, ttl: d >= iso(now - 5 * 864e5) ? H6 : D30 };
}
// The same body, with none of the source's headers but the ones that say how to read it.
function passa(r, cache) {
  const out = new Response(r.body, r);
  for (const k of [...out.headers.keys()]) if (k !== 'content-encoding') out.headers.delete(k);
  out.headers.set('Content-Type', 'application/json; charset=utf-8'); out.headers.set('X-Content-Type-Options', 'nosniff'); out.headers.set('Cache-Control', cache);
  return out;
}
async function mercado(request, env, deps, url) {
  if (request.method !== 'POST') return reply(405, 'Only POST', { Allow: 'POST' });
  const a = env.MASSIVE_KEY ? await acesso(request, env) : 'config';
  if (a !== 'ok') return json(a === 'config' ? 503 : 401, { ok: false, erro: a });
  const text = await request.text();
  let o = null;
  try { o = text.length <= 200 ? JSON.parse(text) : null; } catch { /* refused below */ }
  const x = alvo(o, deps.now());
  if (!x) return json(400, { ok: false, erro: 'pedido' });
  const k = new Request(url.origin + DEV + '/api/_cache/mercado/' + x.id), hit = deps.cache && await deps.cache.match(k).catch(() => null);
  if (hit) return passa(hit, 'no-store');
  let r;
  try { r = await deps.fetch(MASSIVE + x.path, { headers: { Authorization: 'Bearer ' + env.MASSIVE_KEY }, redirect: 'manual', signal: AbortSignal.timeout(30000) }); } catch { return json(502, { ok: false, erro: 'fonte' }); }
  // 403: the plan does not have that day yet. A redirect is not followed: the key goes nowhere else.
  if (r.status !== 200) return json(r.status === 429 ? 429 : r.status === 403 ? 404 : 502, { ok: false, erro: r.status === 429 ? 'limite' : r.status === 403 ? 'dia' : 'fonte' });
  if (!deps.cache) return passa(r, 'no-store');
  const copia = passa(r.clone(), 'max-age=' + x.ttl);
  deps.waitUntil(deps.cache.put(k, copia).catch(() => { /* no cache, no harm */ }));
  return passa(r, 'no-store');
}

export async function dev(request, env, deps = {}) {
  deps = { fetch: (...a) => fetch(...a), cache: null, now: () => Date.now(), waitUntil: () => {}, ...deps };
  const url = new URL(request.url), path = url.pathname.slice(DEV.length);
  if (url.pathname === DEV) return new Response(null, { status: 301, headers: { Location: url.origin + DEV + '/' + url.search } });
  if (!url.pathname.startsWith(DEV + '/')) return reply(404, 'Not found');
  if (path === MERCADO) return mercado(request, env, deps, url);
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

export default {
  fetch: (request, env, ctx) => dev(request, env, { cache: typeof caches !== 'undefined' ? caches.default : null, waitUntil: (p) => ctx.waitUntil(p) }),
  scheduled: (controller, env, ctx) => ctx.waitUntil(renova(env)),
};
