// Prints a new LOGIN block for site/js/config.js. The user and the password are typed at the prompt (or piped in, one
// per line), so they never reach the shell history or a file. Run: node tools/login-hash.mjs
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline';
import { digest } from '../site/js/login.js';

const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const read = async (prompt) => {
  process.stdout.write(prompt);
  return (await lines.next()).value ?? '';
};
const user = await read('User: ');
const password = await read('Password: ');
process.stdin.destroy();
const salt = randomBytes(16).toString('hex');
console.log(`\nexport const LOGIN = {\n  salt: '${salt}',\n  hash: '${await digest(user, password, salt)}',\n};`);
