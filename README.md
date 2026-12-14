# Folio

A portfolio viewer for Trade Republic exports, published at `https://antoniotorres.eu/folio/`, next to
Field Viewer, Bici Viewer and Eco Viewer. It rebuilds the owner's "Carteira TR" tool with a calmer, more professional
UI: the same 11 tabs and calculations, the same strong colours.

The page ships an invented portfolio for the demo. Real numbers enter only through the Trade Republic CSV import and
stay in the visitor's browser (local storage); they never reach this repository or any server.

Nothing personal is in the code: the user's profile, plan, emergency fund and scenario are settings they enter in the
page, kept in their browser with the imported data. The demo uses invented settings for a person who does not exist.

Status: the splash and login, the header, Resumo, Posições, Risco, Histórico, Evolução, Plano, Projeção, Fiscalidade, Calendário, Recomendações and Dados (the CSV import, today's prices, the balance check and
the user's preferences) work; the other tabs are still empty.

## Layout

| Path | What |
|---|---|
| `site/index.html` | The page: splash and login, then the header and the 11 tabs (pt-PT) |
| `site/js/main.js` | Tabs (click, arrow keys, `#address`), the header, and the start after the login |
| `site/js/engine.js` | The calculations of the "Carteira TR" tool (FIFO lots, values, cash, gains, tax, projection, plan), pure and tested |
| `site/js/settings.js` | The user's settings (profile, emergency fund, plan, scenario, account rate) and the demo's invented ones |
| `site/js/inst.js`, `instruments.js` | What each instrument is: public ETF facts (justETF), the user's corrections, a guess by the name |
| `site/js/demo.js` | The invented demo portfolio, dated back from today |
| `site/js/store.js` | The imported portfolio, kept only in this browser |
| `site/js/csv.js` | Reading the Trade Republic Transaction export: the same rules as the "Carteira TR" tool, and a preview before anything changes |
| `site/js/dados.js` | The Dados tab: import, prices, balance check, the user's preferences, the data in use |
| `site/js/resumo.js` | The Resumo tab and the header figures |
| `site/js/risco.js` | The Risco tab: the drop simulator, against the drop the user accepts |
| `site/js/evolucao.js` | The Evolução tab: deposits and securities at cost month by month, today at market value, the interest |
| `site/js/plano.js` | The Plano tab: classes against the profile, the phases, the plan's execution, the defensive class month by month, the user's rules |
| `site/js/projecao.js` | The Projeção tab: ten years in three scenarios, the sale tax, the notes from Histórico |
| `site/js/recomendacoes.js` | The Recomendações tab: the best ETF of three categories from a justETF base (`site/data/reco.js`, not in git, or pasted JSON), filtered by the user's filters and scored by the page's method |
| `site/js/calendario.js` | The Calendário tab: what was done since the plan started, the lots' tax dates, the user's reviews and reminders, the estimates, advice and what is left to confirm |
| `site/js/fiscalidade.js` | The Fiscalidade tab: the exclusion by holding period, the lots' timeline, a total sale, the sales for Anexo J, the yearly obligations |
| `site/js/historico.js` | The Histórico tab: the portfolio in the crises since 1999, from monthly index returns |
| `site/data/historico.js` | The index series of Histórico (Curvo Backtest, Eurostat). Not in git: third-party data, kept local |
| `site/data/reco.js` | The ETF base of Recomendações (justETF profile pages). Not in git: third-party data, kept local |
| `site/js/posicoes.js` | The Posições tab: the compact table (cards on a phone), the distribution, concentration and US exposure |
| `site/js/tip.js` | The floating tip (hover and keyboard focus) |
| `site/js/gate.js`, `login.js`, `config.js` | Splash and login screen; only a salted hash of the login is committed |
| `site/css/app.css` | Option B, Swiss: Instrument Sans, the artifact's strong colours, the antoniotorres.eu brand layer |
| `site/vendor/instrument-sans/` | Instrument Sans v4 (variable: weight 400 to 700, width 75% to 100%), unmodified files under the SIL OFL, so the page contacts no third party |
| `tools/login-hash.mjs` | Prints a new login hash |
| `site/js/refdata.js` | Reference data imported in Dados (Histórico and Recomendações): check, keep, delete |
| `worker/site.js` | The Cloudflare Worker that serves the page at `antoniotorres.eu/folio` and moves the old address `/money-viewer` on to it |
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

As in Eco Viewer:

1. GitHub: repository `antoniotorres-clients/folio`, public (Pages on the Free plan needs it; the repository holds
   no data or secrets). Settings, Pages, Source: GitHub Actions. A push to `main` runs `deploy.yml`, which publishes
   `site/` to `https://antoniotorres-clients.github.io/folio/`. It stops if `site/data/` is there.
2. Cloudflare, zone `antoniotorres.eu`: Workers and Pages, create a Worker (for example `folio-site`), paste
   `worker/site.js`, deploy. Then add four routes to it: `antoniotorres.eu/folio` and `antoniotorres.eu/folio/*`, and
   for the page's first address `antoniotorres.eu/money-viewer` and `antoniotorres.eu/money-viewer/*` (they answer
   with a permanent redirect to the same path under `/folio`).
3. Check `https://antoniotorres.eu/folio/`: the splash, the login, then the tabs; and "Vê a demonstração". Check that
   `https://antoniotorres.eu/money-viewer/` moves on to it.

The GitHub Pages address moves visitors on to `antoniotorres.eu/folio/` (script `address` in `index.html`), so
set up the Worker route right after the first deploy.

The page was first published as Money Viewer, from the repository `antoniotorres-clients/money-viewer`. The browser
keys (`money.*`) and the type of the reference data file (`money-viewer-referencia`) keep that name, so what a browser
kept before the rename still loads.

## Reference data

Histórico and Recomendações need third-party data: the index series (Curvo Backtest, Eurostat) and the ETF base
(justETF). It is never in git nor on the server, where a file would be open to anyone who knows its address, login or
not. Locally the page reads `site/data/historico.js` and `site/data/reco.js` (git-ignored). Elsewhere, import the file
`folio-dados.json` in Dados, once in each browser: the page only parses it and keeps it in the browser, like
the portfolio. Without it, the two tabs say what is missing and the others work as before.
