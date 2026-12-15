// Prints a new refresh code for the "Atualizar" button: 32 random bytes, base64url (43 characters). Put it in the
// Worker as the secret FOLIO_TOKEN and type it once in Definições, in each browser. It is printed, never saved.
// Run: node tools/refresh-token.mjs
import { randomBytes } from 'node:crypto';

console.log(randomBytes(32).toString('base64url'));
