// Opens the page in the Chrome already on the machine, with nothing installed: the DevTools protocol over Node's own
// WebSocket. The files of site/ are served through the Worker's code (worker/site.js), so the page is tested with the
// headers it has in public. The login is a fictional one, the answers of the server too, and nothing leaves the machine.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { handle, BASE, PAGES_ORIGIN } from '../../worker/site.js';
import { digest } from '../../site/js/login.js';

export const USER = 'visitante', PASS = 'ficticia';
export const PAGES = [...readFileSync('site/index.html', 'utf8').matchAll(/<section class="pane" id="(\w+)"/g)].map((m) => m[1]);
const SALT = '00', HASH = await digest(USER, PASS, SALT);
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const CHROME = [process.env.CHROME_PATH, '/usr/bin/google-chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
const LIMIT = 15000; // ms: how long a condition may take before the test fails
const START = 60000; // ms: how long Chrome may take to open; the first ones on a new machine took over 15 s
// Not found on purpose: the optional local data, which is never published, the icon a browser asks for at the root of the
// address, and a server without its secrets.
const EXPECTED = /\/data\/(reco|historico)\.js$|\/\/[^/]+\/favicon\.ico$|\/api\/\w+$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// What GitHub Pages would answer: site/ without the local data, with the fictional login in config.js.
function published(path) {
  if (path === '/') path = '/index.html';
  if (path === '/js/config.js') return new Response(`export const LOGIN = ${JSON.stringify({ salt: SALT, hashes: [HASH] })};`, { headers: { 'Content-Type': TYPE['.js'] } });
  const file = join('site', decodeURIComponent(path));
  if (path.includes('..') || path.startsWith('/data/') || !existsSync(file) || !statSync(file).isFile()) return new Response('', { status: 404 });
  return new Response(readFileSync(file), { headers: { 'Content-Type': TYPE[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' } });
}

const direct = globalThis.fetch;
globalThis.fetch = async (url, init) => (String(url).startsWith(PAGES_ORIGIN + BASE) ? published(new URL(url).pathname.slice(BASE.length)) : direct(url, init));

// One Chrome, one page and its address. api: the server's answers by path ({ atualizar, referencia }), else "config".
// stop() closes everything.
export async function open(api = {}) {
  if (!CHROME) throw new Error('Chrome was not found: set CHROME_PATH to its program');
  const server = createServer(async (q, r) => {
    const url = `http://${q.headers.host}${q.url}`, name = q.url.split('/api/')[1];
    let a;
    if (name && api[name]) a = new Response(JSON.stringify(api[name]), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    else if (q.url === '/frame') a = new Response(`<iframe src="http://localhost:${q.headers.host.split(':')[1]}${BASE}/"></iframe>`, { headers: { 'Content-Type': 'text/html' } });
    else a = await handle(new Request(url, { method: q.method, body: q.method === 'POST' ? '{}' : undefined }));
    r.writeHead(a.status, Object.fromEntries(a.headers));
    r.end(Buffer.from(await a.arrayBuffer()));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`, home = `${origin}${BASE}/`;
  const dir = mkdtempSync(join(tmpdir(), 'folio-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', 'about:blank'], { stdio: 'ignore' });
  const over = new Promise((r) => chrome.on('exit', r));

  let ws, n = 0;
  const waiting = new Map(), problems = [];
  const stop = async () => {
    try { ws.send(JSON.stringify({ id: ++n, method: 'Browser.close' })); } catch { /* never opened */ }
    await Promise.race([over, sleep(3000)]);
    chrome.kill();
    server.closeAllConnections(); server.close();
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows may still hold a file; it is in the temporary folder */ }
  };
  // A command Chrome does not answer fails with its name, instead of holding the test forever.
  const send = (method, params = {}) => new Promise((ok, no) => {
    const id = ++n, late = setTimeout(() => { waiting.delete(id); no(new Error('Chrome did not answer: ' + method + ' ' + (params.expression || params.url || ''))); }, LIMIT);
    waiting.set(id, { ok: (v) => { clearTimeout(late); ok(v); }, no: (e) => { clearTimeout(late); no(e); } });
    ws.send(JSON.stringify({ id, method, params }));
  });

  try {
    for (const end = Date.now() + START; !ws; await sleep(100)) {
      if (Date.now() > end) throw new Error('Chrome did not open');
      try {
        const port = readFileSync(join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0];
        const tab = (await (await direct(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
        const s = new WebSocket(tab.webSocketDebuggerUrl);
        await new Promise((ok, no) => { s.onopen = ok; s.onerror = no; });
        ws = s;
      } catch { /* not ready yet */ }
    }
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data), p = d.params;
      if (d.id) { const w = waiting.get(d.id); waiting.delete(d.id); if (w) d.error ? w.no(new Error(d.error.message)) : w.ok(d.result); }
      else if (d.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
      else if (d.method === 'Runtime.exceptionThrown') problems.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
      else if (d.method === 'Runtime.consoleAPICalled' && p.type === 'error') problems.push('console: ' + p.args.map((a) => a.description || a.value).join(' '));
      else if (d.method === 'Log.entryAdded' && p.entry.level === 'error' && !(p.entry.source === 'network' && EXPECTED.test(p.entry.url))) problems.push(`${p.entry.source}: ${p.entry.text} ${p.entry.url || ''}`);
    };
    for (const part of ['Page', 'Runtime', 'Log']) await send(part + '.enable');
  } catch (e) { await stop(); throw e; }

  const page = {
    home, origin, stop, send,
    // Errors since the last call: exceptions, console errors, files not found and what the content policy blocked.
    problems: () => problems.splice(0),
    // The value of an expression in the page.
    async ev(expression) {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\nin: ' + expression);
      return r.result.value;
    },
    // Waits for an expression to be true, instead of for a time: a slow machine only takes longer.
    async until(expression) {
      for (const end = Date.now() + LIMIT; Date.now() < end; await sleep(50)) { try { if (await page.ev(expression)) return; } catch { /* the page is loading */ } }
      throw new Error('never came true: ' + expression + '\nproblems: ' + JSON.stringify(problems));
    },
    async click(selector) { await page.until(`!!document.querySelector(${JSON.stringify(selector)})`); await page.ev(`document.querySelector(${JSON.stringify(selector)}).click()`); },
    async type(selector, text) {
      await page.until(`!!document.querySelector(${JSON.stringify(selector)})`);
      await page.ev(`(() => { const f = document.querySelector(${JSON.stringify(selector)}); f.focus(); if (f.select) f.select(); })()`);
      await send('Input.insertText', { text });
    },
    size: (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 800 }),
    async go(id) { await page.ev(`location.hash = '${id}'`); await page.until(`!document.getElementById('${id}').hidden`); await page.ev('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))'); },
    text: (selector) => page.ev(`document.querySelector(${JSON.stringify(selector)}).innerText`),
    // The page left behind is marked, so that the wait is for the new one.
    async load(url = home) { await page.ev('window.left = true'); await send('Page.navigate', { url }); await page.until(`!window.left && document.readyState === 'complete'`); },
    // The page as a browser that kept these keys (and nothing else) finds it. login: already in, with the fictional one.
    async start(kept = {}, login = true) {
      await page.load(origin + BASE + '/favicon.svg');
      const all = { ...(login ? { 'money.login': HASH, 'money.acesso': 'a'.repeat(64), 'money.setup.v1': '1' } : {}), ...kept };
      await page.ev(`localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(${JSON.stringify(all)})) localStorage.setItem(k, v)`);
      problems.length = 0;
      await page.load();
      if (login) await page.until(IN);
    },
    // The demo, past its guided visit, which opens a moment after the page.
    async demo() { await page.start({}, false); await page.click('#gateDemo'); await page.until(`document.body.classList.contains('visiting')`); await page.click('#visitSkip'); await page.until(`!document.body.classList.contains('visiting')`); },
  };
  return page;
}
const IN = `!document.body.classList.contains('locked')`;
