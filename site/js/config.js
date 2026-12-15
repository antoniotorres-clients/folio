// Public configuration. Nothing here is secret.

// The logins of the page (gate.js): one salt and a salted hash per login, never the credentials. The user name is part
// of what is hashed, so one salt serves every login and an attempt costs one hash. To change them, run
// `node tools/login-hash.mjs` and paste its output here; every browser is then asked again.
export const LOGIN = {
  salt: '11e414d0aab419abbc0b1f5d77c7c2e6',
  hashes: [
    '03fb874b7de14d6842fe079d6fa624b295bc130db877600bab6e6d90273eb89a',
    '9f94b8ebfe63074326d7123c490c7d86836601552847ede7c189249d31d89f3e',
  ],
};
