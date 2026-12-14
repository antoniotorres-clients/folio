# Money Viewer

A portfolio viewer for Trade Republic exports, to be published at `https://antoniotorres.eu/money-viewer/`, next to
Field Viewer, Bici Viewer and Eco Viewer. It rebuilds the owner's "Carteira TR" tool with a calmer, more professional
UI: the same 11 tabs and calculations, the same strong colours.

The page ships an invented portfolio for the demo. Real numbers enter only through the Trade Republic CSV import and
stay in the visitor's browser (local storage); they never reach this repository or any server.

Status: skeleton. The splash and login, the header and the 11 tabs are in place; the tabs are still empty.

## Layout

| Path | What |
|---|---|
| `site/index.html` | The page: splash and login, then the header and the 11 tabs (pt-PT) |
| `site/js/main.js` | Tabs (click, arrow keys, `#address`) and the start after the login |
| `site/js/gate.js`, `login.js`, `config.js` | Splash and login screen; only a salted hash of the login is committed |
| `site/css/app.css` | Option B, Swiss: Instrument Sans, the artifact's strong colours, the antoniotorres.eu brand layer |
| `site/vendor/instrument-sans/` | Instrument Sans v4 (variable: weight 400 to 700, width 75% to 100%), unmodified files under the SIL OFL, so the page contacts no third party |
| `tools/login-hash.mjs` | Prints a new login hash |
| `tests/` | Smoke test and unit tests (`node --test`) |

## Commands

| Command | What it does |
|---|---|
| `npm test` | Smoke test (page, every script parses, no plain login, no third-party request), then the unit tests |
| `python -m http.server 8766 --bind 127.0.0.1 -d site` | Serves the page at `http://127.0.0.1:8766/` |
| `node tools/login-hash.mjs` | Asks for a user and a password and prints the `LOGIN` block for `site/js/config.js` |

No dependencies to install: Node 22 runs the tests. The page uses ES modules, so open it through the local server,
not as a file.

## Login

`site/js/config.js` holds only a salt and a PBKDF2 hash (a million rounds of SHA-256). The login keeps passers-by out
and nothing more: the code is public and runs in the browser. Who has no login can open the demo from the login screen
("Vê a demonstração"); nothing is remembered, so a reload asks again.

## Deploy

Not yet: a public repository `antoniotorres-clients/money-viewer`, GitHub Pages and a Cloudflare Worker route
`antoniotorres.eu/money-viewer`, as in Eco Viewer.
