// Public configuration. Nothing here is secret.

// The logins of the page (gate.js): one salt and a salted hash per login, never the credentials. The user name is part
// of what is hashed, so one salt serves every login and an attempt costs one hash. To change them, run
// `node tools/login-hash.mjs` and paste its output here; every browser is then asked again.
export const LOGIN = {
  salt: '864ed46d89c19bfcb066a5adf9302466',
  hashes: [
    'c0a3dcd5917f9784311f7b0b49c26cdaccee83b1a951c5f48aafc6312bf2af0c',
  ],
};
