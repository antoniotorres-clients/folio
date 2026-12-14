// Address proxy for Folio: a stateless Cloudflare Worker on antoniotorres.eu.
//
// GitHub Pages publishes the page at antoniotorres-clients.github.io/folio/ (the repository's name). This Worker
// serves those same files at antoniotorres.eu/folio, so the browser keeps showing antoniotorres.eu. It only serves
// the public files of the page. It stores nothing and logs nothing.
//
// The page was first published as Money Viewer at antoniotorres.eu/money-viewer: that address answers with a
// permanent redirect to the same path under /folio, so links and bookmarks keep working. Same origin, so whatever the
// page keeps in the browser is still there.
//
// Deploy: paste this file into a Worker in the Cloudflare dashboard and add its four routes (see README).

export const PAGES_ORIGIN = 'https://antoniotorres-clients.github.io';
export const BASE = '/folio';
export const OLD_BASE = '/money-viewer';

// Request headers passed on, so that the browser cache keeps working. Nothing else (no cookies) is sent.
const FORWARDED = ['Accept', 'If-None-Match', 'If-Modified-Since'];

const under = (pathname, base) => pathname === base || pathname.startsWith(base + '/');

// The GitHub Pages address for a path under BASE, or null for anything else. The paths are the same on both sides.
export function upstreamUrl(requestUrl) {
  const url = new URL(requestUrl);
  return under(url.pathname, BASE) ? PAGES_ORIGIN + url.pathname + url.search : null;
}

// The new address for a path under OLD_BASE, or null for anything else.
export function movedUrl(requestUrl) {
  const url = new URL(requestUrl);
  return under(url.pathname, OLD_BASE) ? url.origin + BASE + url.pathname.slice(OLD_BASE.length) + url.search : null;
}

// A redirect from GitHub Pages (such as /folio to /folio/) must stay on the public address.
export function publicLocation(location, publicOrigin) {
  if (!location) return location;
  if (location === PAGES_ORIGIN + BASE || location.startsWith(PAGES_ORIGIN + BASE + '/')) return publicOrigin + location.slice(PAGES_ORIGIN.length);
  return location;
}

function reply(status, message, extra = {}) {
  return new Response(message + '\n', {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

export async function handle(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'Only GET and HEAD', { Allow: 'GET, HEAD' });
  const url = new URL(request.url);
  const moved = movedUrl(request.url);
  if (moved) return new Response(null, { status: 301, headers: { Location: moved } });
  const target = upstreamUrl(request.url);
  if (!target) return reply(404, 'Not found');

  const headers = {};
  for (const name of FORWARDED) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }

  let upstream;
  try {
    upstream = await fetch(target, { method: request.method, headers, redirect: 'manual' });
  } catch {
    return reply(502, 'The page could not be reached');
  }

  const out = new Headers(upstream.headers);
  out.delete('Set-Cookie');
  const location = out.get('Location');
  if (location) out.set('Location', publicLocation(location, url.origin));
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}

export default {
  fetch: (request) => handle(request),
};
