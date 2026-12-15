// Prints a new LOGIN block for site/js/config.js, with one salt and a hash per login. Each user and password is typed
// at the prompt (or piped in, one per line); an empty user ends. They never reach the shell history or a file.
// Run: node tools/login-hash.mjs
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline';
import { digest } from '../site/js/login.js';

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
const salt = randomBytes(16).toString('hex');
const hashes = [];
for (const [user, password] of logins) hashes.push(await digest(user, password, salt));
console.log(`\nexport const LOGIN = {\n  salt: '${salt}',\n  hashes: [\n${hashes.map((h) => `    '${h}',\n`).join('')}  ],\n};`);
