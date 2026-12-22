// Folio installed: the manifest and its icons, the steps for each device, and how a file is saved in each place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aparelho, passos } from '../site/js/instalar.js';
import { guarda, guardado, dito } from '../site/js/guardar.js';

const read = (f) => readFileSync(new URL('../site/' + f, import.meta.url));
const size = (f) => { const b = read(f); assert.equal(b.toString('latin1', 1, 4), 'PNG', f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const head = read('index.html').toString('utf8').split('</head>')[0];

test('the manifest opens the page in its own window, within its address, with icons of the size they say', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.deepEqual([m.id, m.name, m.short_name, m.start_url, m.scope, m.display, m.lang], ['/folio/', 'Folio', 'Folio', './', './', 'standalone', 'pt-PT']);
  for (const i of m.icons) { const n = Number(i.sizes.split('x')[0]); assert.deepEqual(size(i.src), [n, n]); }
  assert.deepEqual(m.icons.map((i) => i.sizes + (i.purpose ? ' ' + i.purpose : '')), ['192x192', '512x512', '512x512 maskable']);
  assert.deepEqual(size('apple-touch-icon.png'), [180, 180]);
  assert.match(head, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(head, /<link rel="apple-touch-icon" href="apple-touch-icon\.png">/);
  assert.match(head, /; manifest-src 'self';/);
  assert.equal(head.match(/<meta name="theme-color" content="([^"]+)">/)[1], m.theme_color);
  const css = read('css/app.css').toString('utf8').split('html[data-theme="dark"]')[1];
  assert.match(css, new RegExp('--mbar-bg: ' + m.theme_color)); // the colours of the dark theme, the page's default
  assert.match(css, new RegExp('--bg: ' + m.background_color));
});

const UA = {
  iphone: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 Version/18.6 Mobile/15E148 Safari/604.1', maxTouchPoints: 5, standalone: false },
  ipad: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.6 Safari/605.1.15', maxTouchPoints: 5, standalone: false },
  mac: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.6 Safari/605.1.15', maxTouchPoints: 0 },
  android: { userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36', maxTouchPoints: 5 },
  windows: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36', maxTouchPoints: 0 },
};
test('the steps are those of the device, and none once installed', () => {
  assert.deepEqual(Object.values(UA).map((n) => aparelho(n, false)), ['ios', 'ios', 'computador', 'android', 'computador']);
  assert.equal(aparelho({ ...UA.iphone, standalone: true }, false), 'app');
  assert.equal(aparelho(UA.android, true), 'app');
  assert.equal(passos('app'), null);
  for (const k of ['ios', 'android', 'computador']) assert.ok(passos(k).passos.length >= 2 && passos(k).nota, k);
  const ios = passos('ios');
  assert.match(ios.passos[0], /guarda primeiro uma cópia/);
  assert.match(ios.nota, /começa vazio/);
});

test('installed on an iPhone a file goes through the share sheet, and only an ended share is saved', async (t) => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => Object.defineProperty(globalThis, 'navigator', old));
  const on = (n) => Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { standalone: true, maxTouchPoints: 5, canShare: () => true, ...n } });
  const stop = (name) => async () => { throw Object.assign(new Error(name), { name }); };
  let got;
  on({ share: async (d) => { got = d.files[0]; } });
  assert.equal(await guarda('a.json', '{"x":1}', 'application/json'), 'partilha');
  assert.deepEqual([got.name, got.type, await got.text()], ['a.json', 'application/json', '{"x":1}']);
  on({ canShare: (d) => d.files[0].type === 'text/plain', share: async (d) => { got = d.files[0]; } });
  assert.equal(await guarda('a.ics', 'x', 'text/calendar'), 'partilha');
  assert.deepEqual([got.name, got.type], ['a.ics', 'text/plain']);
  for (const [name, como] of [['AbortError', 'cancelada'], ['NotAllowedError', 'toque'], ['DataError', 'falhou']]) {
    on({ share: stop(name) });
    assert.equal(await guarda('a.json', '{}', 'application/json'), como);
    assert.equal(guardado(como), false);
    assert.notEqual(dito(como, 'a.json', 'Cópia guardada').tone, 'ok');
    assert.doesNotMatch(dito(como, 'a.json', 'Cópia guardada').t, /Cópia guardada/);
  }
  on({ canShare: undefined });
  assert.equal(await guarda('a.json', '{}', 'application/json'), 'falhou');
  assert.ok(guardado('descarga') && guardado('partilha'));
  assert.match(dito('descarga', 'a.json', 'Cópia guardada').t, /^Cópia guardada no ficheiro a\.json, /);
});
