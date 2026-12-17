// Prints a new admin code for the Worker: 32 random bytes, base64url (43 characters). Put it in the Worker as the
// secret FOLIO_TOKEN; "node tools/etf-base.mjs publicar" asks for it. Since 2026-12-17 the refresh button no longer
// uses it (the login's own key does: tools/login-hash.mjs, FOLIO_ACESSOS). It is printed, never saved.
// Run: node tools/refresh-token.mjs
import { randomBytes } from 'node:crypto';

console.log(randomBytes(32).toString('base64url'));
