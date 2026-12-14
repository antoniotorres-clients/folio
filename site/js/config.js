// Public configuration. Nothing here is secret.

// Shared login of the page (gate.js): only a salted hash, never the credentials. To change it, run
// `node tools/login-hash.mjs` and paste its output here; every browser is then asked again.
// PLACEHOLDER: made from random credentials that were thrown away, so no login opens the page until the real one is
// set; "Vê a demonstração" still does.
export const LOGIN = {
  salt: '58df0fe26421cd8e6ffa3a28f2c8d5b3',
  hash: '548f1722529239c4e4189fa5cd7638b225442881299d5485e9ead6797b72ee14',
};
