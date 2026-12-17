// The share card (OUT-10): what WhatsApp, Teams and others show when antoniotorres.eu/folio/ is shared.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const head = page.slice(0, page.indexOf('</head>'));
const meta = (key) => head.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)">`))?.[1];
const ADDRESS = 'https://antoniotorres.eu/folio/';

test('the share card is complete, in pt-PT, with absolute addresses, and the tab keeps the bare name', () => {
  assert.match(head, /<title>Folio<\/title>/);
  const title = 'Folio - A tua carteira, por extenso.';
  assert.equal(meta('og:title'), title);
  assert.equal(meta('twitter:title'), title);
  const description = meta('description');
  assert.match(description, /^Importa o export da Trade Republic/);
  assert.equal(meta('og:description'), description);
  assert.equal(meta('twitter:description'), description);
  assert.equal(meta('og:type'), 'website');
  assert.equal(meta('og:url'), ADDRESS);
  assert.match(head, new RegExp(`<link rel="canonical" href="${ADDRESS.replace(/[./]/g, '\\$&')}">`));
  assert.equal(meta('twitter:card'), 'summary_large_image');
  assert.match(meta('og:image'), new RegExp('^' + ADDRESS.replace(/[./]/g, '\\$&') + 'og-image\\.png\\?v=\\d+$'));
  assert.equal(meta('twitter:image'), meta('og:image'));
  assert.ok(meta('og:image:alt'));
  assert.equal(meta('twitter:image:alt'), meta('og:image:alt'));
  assert.doesNotMatch(meta('og:image:alt'), /\d|€/, 'the card shows no amount, so its description names none');
});

test('the card image is the 1200x630 PNG it names, light enough for chat apps', () => {
  const png = readFileSync(new URL('../site/og-image.png', import.meta.url));
  assert.equal(png.toString('latin1', 1, 4), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.equal(String(png.readUInt32BE(16)), meta('og:image:width'));
  assert.equal(String(png.readUInt32BE(20)), meta('og:image:height'));
  assert.ok(png.length < 300 * 1024, `og-image.png is ${png.length} bytes; WhatsApp may drop a heavier preview`);
});

test('the favicon comes as a 32x32 PNG beside the SVG', () => {
  assert.match(head, /<link rel="icon" href="favicon\.png" sizes="32x32" type="image\/png">/);
  assert.match(head, /<link rel="icon" href="favicon\.svg" type="image\/svg\+xml">/);
  const png = readFileSync(new URL('../site/favicon.png', import.meta.url));
  assert.equal(png.toString('latin1', 1, 4), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [32, 32]);
});
