// The logins of the page. Each user and password is typed at the prompt (or piped in, one per line); an empty user
// ends. They never reach the shell history or a file.
//
//   node tools/login-hash.mjs            a new LOGIN block for site/js/config.js (a new salt, a hash per login: every
//                                        browser logs in again) and the Worker's secret FOLIO_ACESSOS
//   node tools/login-hash.mjs --acessos  only FOLIO_ACESSOS, for the logins already in site/js/config.js: each one typed
//                                        is checked against its hash, so a typo is caught before it reaches the Worker
//
// FOLIO_ACESSOS holds, comma-separated, the SHA-256 of the key to the server (site/js/login.js accessKey) of each login
// allowed to get the server's data, never the key itself. Only the owner's login is allowed (the price sources' terms
// are for personal use): for the secret, type that login alone. Paste it in Cloudflare, in the Worker's secrets; it is
// printed, never saved.
import { randomBytes, createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { digest, accessKey } from '../site/js/login.js';
import { LOGIN } from '../site/js/config.js';

const only = process.argv.includes('--acessos');
const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const read = async (prompt) => {
  process.stdout.write(prompt);
  return (await lines.next()).value ?? '';
};
const logins = [];
for (;;) {
  const user = await read(logins.length ? 'User (empty to end): ' : 'User: ');
  if (!user.trim()) break;
  logins.push([user, await read('Password: ')]);
}
process.stdin.destroy();
if (!logins.length) {
  console.error('\nNo login typed: nothing printed.');
  process.exit(1);
}
const salt = only ? LOGIN.salt : randomBytes(16).toString('hex');
const hashes = [], acessos = [];
for (const [user, password] of logins) {
  const h = await digest(user, password, salt);
  if (only && !LOGIN.hashes.includes(h)) {
    console.error(`\nThe login of "${user.trim()}" is not one of site/js/config.js: nothing printed. Type it again, or run without --acessos for new logins.`);
    process.exit(1);
  }
  hashes.push(h);
  acessos.push(createHash('sha256').update(await accessKey(user, password)).digest('hex'));
}
if (!only) console.log(`\nexport const LOGIN = {\n  salt: '${salt}',\n  hashes: [\n${hashes.map((h) => `    '${h}',\n`).join('')}  ],\n};`);
console.log(`\nFOLIO_ACESSOS (the Worker's secret):\n${acessos.join(',')}`);
if (only && logins.length < LOGIN.hashes.length) console.log(`\nOnly ${logins.length} of the ${LOGIN.hashes.length} logins of site/js/config.js: the others will not reach the server.`);
