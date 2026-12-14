// Public configuration. Nothing here is secret.

// Shared login of the page (gate.js): only a salted hash, never the credentials. To change it, run
// `node tools/login-hash.mjs` and paste its output here; every browser is then asked again.
export const LOGIN = {
  salt: '864ed46d89c19bfcb066a5adf9302466',
  hash: 'c0a3dcd5917f9784311f7b0b49c26cdaccee83b1a951c5f48aafc6312bf2af0c',
};
