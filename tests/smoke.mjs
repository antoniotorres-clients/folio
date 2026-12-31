// Smoke test for the static site. No dependencies: runs on plain Node 22.
// Checks that site/index.html exists and has a non-empty <title>, that every JavaScript file under site/ and tools/
// parses (node --check), that no login credential sits next to its hash, that the page asks no third party for
// anything (fonts and scripts are local; prices come through the page's own Worker), and that no EODHD key or refresh
// code is written in the repository.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const failures = [];

const page = join('site', 'index.html');
if (!existsSync(page)) {
  failures.push(`${page} is missing`);
} else {
  const html = readFileSync(page, 'utf8');
  if (!html.startsWith('<!DOCTYPE html>')) failures.push(`${page} does not start with <!DOCTYPE html>`);
  const title = html.match(/<title>([^<]*)<\/title>/);
  if (!title || !title[1].trim()) failures.push(`${page} has no <title>`);
  if (/\{\{/.test(html)) failures.push(`${page} still has a {{placeholder}}`);
}

function files(dir, pattern) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : files(path, pattern);
    return pattern.test(name) ? [path] : [];
  });
}

const scripts = [...files('site', /\.m?js$/), ...files('tools', /\.m?js$/)];
for (const file of scripts) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (error) {
    failures.push(`${file} does not parse:\n${error.stderr}`);
  }
}

const config = readFileSync(join('site', 'js', 'config.js'), 'utf8');
if (!/salt: '[0-9a-f]{32}'/.test(config) || !/hashes: \[\s*'[0-9a-f]{64}'/.test(config)) failures.push('site/js/config.js has no salted LOGIN hashes');
if (/\b(user|password|pass)\s*:/i.test(config)) failures.push('site/js/config.js names a user or a password: only the hash belongs there');

// Anything the browser would fetch from another address: src/href attributes, CSS url() and @import, fetch() and
// import from a full URL. A link the visitor clicks (<a href>) is allowed, and so is the canonical link to the page's
// own public address: the browser never fetches it (the share card's og:image is a <meta content>, not a request).
const remote = [
  /<(?!a\b)[a-z]+\b[^>]*\b(?:src|href)\s*=\s*["']?(?:https?:)?\/\//i,
  /url\(\s*["']?(?:https?:)?\/\//i,
  /@import/i,
  /\bfetch\(\s*["'`](?:https?:)?\/\//i,
  /\bimport\b[^;]*["'](?:https?:)?\/\//i,
];
for (const file of files('site', /\.(html|css|m?js)$/)) {
  const text = readFileSync(file, 'utf8').replace('<link rel="canonical" href="https://antoniotorres.eu/folio/">', '');
  for (const rule of remote) {
    const hit = text.match(rule);
    if (hit) failures.push(`${file} asks a third party for something: ${hit[0].slice(0, 80)}`);
  }
}

// The refresh: only the Worker talks to the sources, with the keys and the code from its secrets; the ETF base tool
// (tools/etf-base.mjs) asks Alpha Vantage with a key typed or set in the environment. The page names no source address
// and no key, except in the bibliography of the Ficha Técnica: links the visitor clicks, in a file of data alone, that
// asks for nothing. Nothing in the repository holds a literal key or code.
const BIB = join('site', 'js', 'bibliografia.js');
for (const file of files('site', /\.(html|css|m?js)$/)) {
  const text = readFileSync(file, 'utf8');
  if (file === BIB) {
    if (/api_token|apikey|data-api\.|\bfetch\b|\bimport\b|XMLHttpRequest|sendBeacon|WebSocket|http:/i.test(text)) failures.push(`${file} asks for something, holds a key or links without https: it is a list of links only`);
  } else if (/eodhd\.com|api_token|data-api\.ecb|alphavantage|massive\.com/i.test(text)) failures.push(`${file} names a data source or its key: only the Worker and the local ETF tool may`);
}
for (const file of [...files('worker', /\.m?js$/), ...files('site', /\.(html|m?js)$/), ...files('tools', /\.m?js$/)]) {
  const text = readFileSync(file, 'utf8');
  if (/api_token=[A-Za-z0-9]{8,}/.test(text)) failures.push(`${file} holds an EODHD key`);
  if (/apikey[=:]\s*['"`]?[A-Z0-9]{12,}/i.test(text)) failures.push(`${file} holds an Alpha Vantage key: it is typed or set in ALPHAVANTAGE_KEY`);
  if (/(EODHD_KEY|FOLIO_TOKEN|FOLIO_ACESSOS|ALPHAVANTAGE_KEY|MASSIVE_KEY)\s*[:=]\s*['"`][^'"`]{8,}/.test(text)) failures.push(`${file} writes a secret's value: it belongs in the Worker's secrets`);
}

if (failures.length) {
  console.error(`Smoke test failed (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log(`Smoke test passed: ${page} and ${scripts.length} script file(s) checked, no third-party request, no key.`);
