// Public configuration. Nothing here is secret.

// The logins of the page (gate.js): one salt and a salted hash per login, never the credentials. The user name is part
// of what is hashed, so one salt serves every login and an attempt costs one hash. To change them, run
// `node tools/login-hash.mjs` and paste its output here; every browser is then asked again.
export const LOGIN = {
  salt: '8ec9c05f73c5445f63f3e4ce098dd8a0',
  hashes: [
    '5610568194f988be7510aa46f5c65b9a72df6fae5838c13927fa06834cc42353',
    'fa0d26de436449a472294c97124e109a2d8d8374cca87c5110bb9250897fbfa5',
  ],
};
