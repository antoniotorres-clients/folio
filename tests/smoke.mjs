// Smoke test for the static site. No dependencies: runs on plain Node 22.
// Checks that site/index.html exists and has a non-empty <title>, that every JavaScript file under site/ and tools/
// parses (node --check), that no login credential sits next to its hash, and that the page asks no third party for
// anything (fonts and scripts are local).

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
if (!/salt: '[0-9a-f]{32}'/.test(config) || !/hash: '[0-9a-f]{64}'/.test(config)) failures.push('site/js/config.js has no salted LOGIN hash');
if (/\b(user|password|pass)\s*:/i.test(config)) failures.push('site/js/config.js names a user or a password: only the hash belongs there');

// Anything the browser would fetch from another address: src/href attributes, CSS url() and @import, fetch() and
// import from a full URL. A link the visitor clicks (<a href>) is allowed.
const remote = [
  /<(?!a\b)[a-z]+\b[^>]*\b(?:src|href)\s*=\s*["']?(?:https?:)?\/\//i,
  /url\(\s*["']?(?:https?:)?\/\//i,
  /@import/i,
  /\bfetch\(\s*["'`](?:https?:)?\/\//i,
  /\bimport\b[^;]*["'](?:https?:)?\/\//i,
];
for (const file of files('site', /\.(html|css|m?js)$/)) {
  const text = readFileSync(file, 'utf8');
  for (const rule of remote) {
    const hit = text.match(rule);
    if (hit) failures.push(`${file} asks a third party for something: ${hit[0].slice(0, 80)}`);
  }
}

if (failures.length) {
  console.error(`Smoke test failed (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log(`Smoke test passed: ${page} and ${scripts.length} script file(s) checked, no third-party request.`);
