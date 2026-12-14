// The address Worker (worker/site.js): antoniotorres.eu/money-viewer served from GitHub Pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upstreamUrl, publicLocation } from '../worker/site.js';

test('the Worker maps only /money-viewer to GitHub Pages', () => {
  assert.equal(upstreamUrl('https://antoniotorres.eu/money-viewer/'), 'https://antoniotorres-clients.github.io/money-viewer/');
  assert.equal(upstreamUrl('https://antoniotorres.eu/money-viewer/js/main.js?x=1'), 'https://antoniotorres-clients.github.io/money-viewer/js/main.js?x=1');
  assert.equal(upstreamUrl('https://antoniotorres.eu/money-viewer'), 'https://antoniotorres-clients.github.io/money-viewer');
  assert.equal(upstreamUrl('https://antoniotorres.eu/money-viewerx/'), null);
  assert.equal(upstreamUrl('https://antoniotorres.eu/eco-viewer/'), null);
});

test('redirects from GitHub Pages stay on the public address', () => {
  assert.equal(publicLocation('https://antoniotorres-clients.github.io/money-viewer/', 'https://antoniotorres.eu'), 'https://antoniotorres.eu/money-viewer/');
  assert.equal(publicLocation('/money-viewer/', 'https://antoniotorres.eu'), '/money-viewer/');
  assert.equal(publicLocation('https://example.org/', 'https://antoniotorres.eu'), 'https://example.org/');
});
