// The address Worker (worker/site.js): antoniotorres.eu/folio served from GitHub Pages, the old address moved on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upstreamUrl, publicLocation, movedUrl, handle } from '../worker/site.js';

test('the Worker maps only /folio to GitHub Pages', () => {
  assert.equal(upstreamUrl('https://antoniotorres.eu/folio/'), 'https://antoniotorres-clients.github.io/folio/');
  assert.equal(upstreamUrl('https://antoniotorres.eu/folio/js/main.js?x=1'), 'https://antoniotorres-clients.github.io/folio/js/main.js?x=1');
  assert.equal(upstreamUrl('https://antoniotorres.eu/folio'), 'https://antoniotorres-clients.github.io/folio');
  assert.equal(upstreamUrl('https://antoniotorres.eu/foliox/'), null);
  assert.equal(upstreamUrl('https://antoniotorres.eu/money-viewer/'), null);
  assert.equal(upstreamUrl('https://antoniotorres.eu/eco-viewer/'), null);
});

test('the old address /money-viewer moves on to the same path under /folio', () => {
  assert.equal(movedUrl('https://antoniotorres.eu/money-viewer/'), 'https://antoniotorres.eu/folio/');
  assert.equal(movedUrl('https://antoniotorres.eu/money-viewer'), 'https://antoniotorres.eu/folio');
  assert.equal(movedUrl('https://antoniotorres.eu/money-viewer/js/main.js?x=1'), 'https://antoniotorres.eu/folio/js/main.js?x=1');
  assert.equal(movedUrl('https://antoniotorres.eu/money-viewerx/'), null);
  assert.equal(movedUrl('https://antoniotorres.eu/folio/'), null);
});

test('a request to the old address gets a 301 without reaching GitHub Pages', async () => {
  const r = await handle(new Request('https://antoniotorres.eu/money-viewer/?x=1'));
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('Location'), 'https://antoniotorres.eu/folio/?x=1');
  assert.equal((await handle(new Request('https://antoniotorres.eu/money-viewer/', { method: 'POST' }))).status, 405);
});

test('redirects from GitHub Pages stay on the public address', () => {
  assert.equal(publicLocation('https://antoniotorres-clients.github.io/folio/', 'https://antoniotorres.eu'), 'https://antoniotorres.eu/folio/');
  assert.equal(publicLocation('/folio/', 'https://antoniotorres.eu'), '/folio/');
  assert.equal(publicLocation('https://example.org/', 'https://antoniotorres.eu'), 'https://example.org/');
});
