# Folio

A portfolio viewer for Trade Republic exports, published at `https://antoniotorres.eu/folio/`, next to
Field Viewer, Bici Viewer and Eco Viewer. It rebuilds the owner's "Carteira TR" tool with a calmer, more readable UI:
the same 11 pages and calculations, in the visual language of banknotes and cheques, plus a Definições page for how
the page behaves in this browser and a Perfil page, with the setup that builds the investor profile from a few answers.

The page ships an invented portfolio for the demo. Real numbers enter only through the Trade Republic CSV import and
stay in the visitor's browser (local storage); they never reach this repository or any server. The refresh button
sends the page's own Worker the ISINs held, never units or amounts, and gets back today's prices and the ECB rate.

Nothing personal is in the code: the user's profile, plan, emergency fund, scenario and wealth outside Trade Republic
are settings they enter in the page, kept in their browser with the imported data. The demo uses invented settings for a person who does not exist.

Status: the splash and login, the menu, Resumo, Posições, Risco, Histórico, Evolução, Plano, Projeção, Fiscalidade,
Calendário, Recomendações, Dados (the CSV import, today's prices, the balance check and the user's preferences,
wealth outside Trade Republic and the tax report's figures included),
Definições (the theme, hiding the amounts, when the login is asked again, the refresh code, a backup file and clearing
everything), the refresh button beside the total (today's prices and the ECB deposit rate) and the setup of the first
login, with the Perfil page (the profile in words, and what is still missing) work.

## Layout

| Path | What |
|---|---|
| `site/index.html` | The page: splash and login, then the menu and the 13 pages, each with its title and one sentence of context (pt-PT) |
| `site/js/main.js` | The menu (links with their own `#address`, so the back button works; a sheet on a phone), the total, and the start after the login |
| `site/js/words.js` | The total in words, as on a cheque (pt-PT) |
| `site/js/engine.js` | The calculations of the "Carteira TR" tool (FIFO lots, values, cash, gains, tax, projection, plan), pure and tested |
| `site/js/settings.js` | The user's settings (profile, emergency fund, plan, scenario, account rate, wealth outside Trade Republic, monthly saving) and the demo's invented ones |
| `site/js/fora.js` | Wealth outside Trade Republic: the net worth in Resumo, the loss against it in Risco, an outside account as the emergency fund, the plan against the monthly saving in Plano |
| `site/js/inst.js`, `instruments.js` | What each instrument is: public ETF facts (justETF), the user's corrections, a guess by the name |
| `site/js/demo.js` | The invented demo portfolio, dated back from today |
| `site/js/store.js` | The imported portfolio, kept only in this browser |
| `site/js/csv.js` | Reading the Trade Republic Transaction export: the same rules as the "Carteira TR" tool, and a preview before anything changes |
| `site/js/dados.js` | The Dados page: import, prices, balance check, the user's preferences, the data in use |
| `site/js/setup.js` | The setup (seven steps answered from lists, opened by itself on the first login with nothing kept, and from Perfil) and the Perfil page with its count in the menu |
| `site/js/sugestao.js` | The model profiles (measured on the index series of Histórico), the suggestion from the objective, the horizon and the drop accepted, what the CSV already answers, the seven parts and the profile in words |
| `site/js/definicoes.js` | The Definições page: the theme, hiding the amounts, when the login is asked again, the backup, clearing everything |
| `site/js/backup.js` | The backup: every part this browser keeps in one JSON file (never the login nor the refresh code), read back with the page's own checks and restored all or nothing |
| `site/js/refresh.js` | The refresh button (beside the total, in the phone bar, "Atualizar agora" in Dados): asks the page's own Worker for today's prices, the monthly closes Evolução lacks (about a year back, once a month per ETF) and the ECB rate, applies the prices to the portfolio (leaving out a quote that jumps more than 30% from a recent price), keeps the tickers, the closes and the rate, and draws the report |
| `site/js/mask.js` | Hiding the amounts in euros and the units (the eye next to the total): a pass over the drawn text that keeps the originals; the calculations are untouched |
| `site/js/app-settings.js` | How the page behaves in this browser (theme, hiding, login mode), kept apart from the investment preferences; read before the login |
| `site/js/resumo.js` | The Resumo page and the figures beside the menu |
| `site/js/risco.js` | The Risco page: the drop simulator, against the drop the user accepts |
| `site/js/evolucao.js` | The Evolução page: deposits, securities at cost and, for the months with every ETF's close, at market value, month by month; today at market value; the interest |
| `site/js/plano.js` | The Plano page: classes against the profile, the phases, the plan's execution, the defensive class month by month, the user's rules |
| `site/js/projecao.js` | The Projeção page: ten years in three scenarios, the sale tax, the notes from Histórico |
| `site/js/recomendacoes.js` | The Recomendações page: the best ETF of three categories from an ETF base (`site/data/reco.js`, not in git, or the reference data file imported in Dados), filtered by the user's filters and scored by the page's method; each ETF's tip names the source and date of its figures |
| `site/js/calendario.js` | The Calendário page: what was done since the plan started, the lots' tax dates, the user's reviews and reminders, the estimates, advice and what is left to confirm, with a "Confirmado" button per point |
| `site/js/fiscalidade.js` | The Fiscalidade page: the exclusion by holding period, the lots' timeline, a total sale, the sales for Anexo J, the yearly obligations, the tax report against the CSV, the aggregation rule decided with the taxable income |
| `site/js/historico.js` | The Histórico page: the portfolio in the crises since 1999, from monthly index returns |
| `site/data/historico.js` | The index series of Histórico (Curvo Backtest, Eurostat). Not in git: third-party data, kept local |
| `site/data/reco.js` | The ETF base of Recomendações, built by `tools/etf-base.mjs` (until 2026-12-15, from justETF profile pages). Not in git: third-party data, kept local |
| `site/data/etf/` | The inputs and runs of `tools/etf-base.mjs`: the Xetra list, `fichas.json`, `fechos.json`, `run-*/`. Not in git |
| `site/js/posicoes.js` | The Posições page: the compact table (cards on a phone), the distribution, concentration and US exposure |
| `site/js/tip.js` | The floating tip (hover and keyboard focus) |
| `site/js/gate.js`, `login.js`, `config.js` | Splash and login screen, kept by the mode chosen in Definições (this browser, this tab, or until some minutes without use); only a salted hash of each login is committed |
| `site/css/app.css` | Direction "Nota": banknote paper and green ink, Source Serif 4 for titles and amounts, Source Sans 3 for the rest; the splash as security paper. Every colour is a token at the top |
| `site/vendor/` | Source Serif 4 and Source Sans 3 (variable, from Fontsource 5.3.2), unmodified files under the SIL OFL, so the page contacts no third party |
| `tools/login-hash.mjs` | Prints new login hashes |
| `tools/refresh-token.mjs` | Prints a new refresh code for the Worker's secret `FOLIO_TOKEN` |
| `tools/etf-base.mjs` | Builds the ETF base of Recomendações on the owner's machine (see [ETF base](#etf-base)); `etf-dados.mjs` and `etf-metricas.mjs` hold its pure functions, `xlsx.mjs` reads the Xetra list |
| `site/js/refdata.js` | Reference data imported in Dados (Histórico and Recomendações): check, keep, delete |
| `worker/site.js` | The Cloudflare Worker that serves the page at `antoniotorres.eu/folio`, moves the old address `/money-viewer` on to it, and answers the refresh button at `/folio/api/atualizar` (EODHD quotes and monthly closes, and the ECB, with the key from its secrets) |
| `tests/` | Smoke test and unit tests (`node --test`) |

## Commands

| Command | What it does |
|---|---|
| `npm test` | Smoke test (page, every script parses, no plain login, no third-party request, no key or source address in the page), then the unit tests |
| `python -m http.server 8766 --bind 127.0.0.1 -d site` | Serves the page at `http://127.0.0.1:8766/` |
| `node tools/login-hash.mjs` | Asks for each user and password (an empty user ends) and prints the `LOGIN` block for `site/js/config.js` |
| `node tools/refresh-token.mjs` | Prints a random refresh code (43 characters) for the Worker's secret `FOLIO_TOKEN` |
| `node tools/etf-base.mjs fichas \| fechos \| base \| candidatos` | Builds the ETF base of Recomendações: see [ETF base](#etf-base) |

No dependencies to install: Node 22 runs the tests. The page uses ES modules, so open it through the local server,
not as a file. The local server has no Worker, so there the refresh button says that this address has no refresh
server.

## Login

`site/js/config.js` holds only a salt and one PBKDF2 hash per login (a million rounds of SHA-256). The login keeps passers-by out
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
3. In the same Worker, Settings, Variables and Secrets, add two secrets (type Secret, never Text): `EODHD_KEY`, the
   API key of a free account at eodhd.com, and `FOLIO_TOKEN`, a code from `node tools/refresh-token.mjs`. Neither is
   ever written in the repository. Deploy again.
4. Check `https://antoniotorres.eu/folio/`: the splash, the login, then the pages; and "Vê a demonstração". Check that
   `https://antoniotorres.eu/money-viewer/` moves on to it.
5. In Definições, Atualização, type the code of `FOLIO_TOKEN` once in each browser; then use the refresh icon
   beside the total.

The GitHub Pages address moves visitors on to `antoniotorres.eu/folio/` (script `address` in `index.html`), so
set up the Worker route right after the first deploy.

The page was first published as Money Viewer, from the repository `antoniotorres-clients/money-viewer`. The browser
keys (`money.*`) and the type of the reference data file (`money-viewer-referencia`) keep that name, so what a browser
kept before the rename still loads.

## Reference data

Histórico and Recomendações need third-party data: the index series (Curvo Backtest, Eurostat) and the ETF base
(see below). It is never in git nor on the server, where a file would be open to anyone who knows its address, login or
not. Locally the page reads `site/data/historico.js` and `site/data/reco.js` (git-ignored). Elsewhere, import the file
`folio-dados.json` in Dados, once in each browser: the page only parses it and keeps it in the browser, like
the portfolio. Without it, the two pages say what is missing and the others work as before.

### ETF base

`tools/etf-base.mjs` builds the base on the owner's machine, from sources whose terms allow it (justETF's forbid
automated requests). Everything it reads and writes is in `site/data/etf/`, which git ignores.

| Part | Source |
|---|---|
| TER, use of profits, replication, benchmark, Xetra symbol | The Xetra ETF list of Deutsche Börse ("List of tradable ETFs & ETPs", an xlsx downloaded by hand) |
| Returns at 1, 3 and 5 years and in 2022, volatility, maximum drawdowns | Computed by Folio (`tools/etf-metricas.mjs`) from the weekly Xetra closes in euros, adjusted for distributions, of Alpha Vantage (free key) |
| Category, focus, fund size, launch, holdings, top 10, US weight | `fichas.json`, written by hand from each issuer's factsheet, with its source and date |

The figures run to the last weekly close of the last whole month. The return goes from the close on or before the same
day 1, 3 or 5 years earlier; the volatility is the sample standard deviation of the weekly returns times the square
root of 52; the drawdown is the deepest fall from a previous high, close to close, over 3 or 5 years and since the
first close (a fall that recovers within the week does not count). A period the closes do not cover gives no figure. Each ETF carries `fontes` (costs, returns and risk, ficha), shown in its tip.

1. Once: `node tools/etf-base.mjs fichas` starts `fichas.json` from the base in `site/data/reco.js` (marked with its
   source and date; replace each with the issuer's factsheet over time). A ficha may give `ter`, `politica`,
   `replicacao` or `simbolo` (an Alpha Vantage symbol such as `X9I1.DEX`; `node tools/etf-base.mjs procurar <ISIN>`
   lists the ones it knows) when the Xetra list lacks the ETF or is behind.
2. Once a month, after the month closes: download the Xetra list into `site/data/etf/`, then
   `node tools/etf-base.mjs fechos`. It asks Alpha Vantage for each ETF's whole weekly history
   (`TIME_SERIES_WEEKLY_ADJUSTED`, `<Xetra symbol>.DEX`), one call per ETF, at most 25 a run (`--max`), the free
   key's daily limit; 35 ETFs take two days. The key is free (an email at alphavantage.co/support), from
   `ALPHAVANTAGE_KEY` or typed when asked, never written. Its terms allow personal, non-commercial use.
3. `node tools/etf-base.mjs base` writes `reco.js`, `folio-dados.json` (with the Histórico series) and
   `comparacao.tsv` (against the base the page has now) in a new `run-*` folder; `--instalar` also puts `reco.js` in
   `site/data/`, keeping the old one in the run folder; `--ref YYYY-MM-DD` computes to another day. Import
   `folio-dados.json` in Dados in each browser.
4. `node tools/etf-base.mjs candidatos --ter 0.3 --indice "MSCI World"` lists accumulating IE and LU ETFs of the Xetra
   list without a ficha; write a ficha to add one.

## Refresh

The refresh button (the icon beside the total and in the phone bar, or "Atualizar agora" in Dados) asks the page's own
Worker (`POST /folio/api/atualizar`), never a third party: the browser talks to its own address only. The Worker
checks the refresh code (`FOLIO_TOKEN`, sent as a bearer token; an empty or short secret refuses everything) and the
origin, then asks two sources and nothing else:

- EODHD (`eodhd.com`, free plan: 20 requests a day, quotes 15 to 20 minutes late): the listing of each ISIN in euros,
  Xetra first (one search per ISIN, kept 30 days), then one live quote request for all of them (kept 15 minutes).
  The Trade Republic app quotes LS Exchange, so prices can differ by cents. The free plan's terms are for private,
  non-commercial use: the data is not shown to others.
- The ECB data API (`data-api.ecb.europa.eu`, no key): the deposit facility rate (kept 6 hours).

The movements are not refreshed (Trade Republic has no API for them: import the CSV), nor the ETF base of
Recomendações (rebuilt once a month on the owner's machine, see [ETF base](#etf-base): it comes from the reference data file). The report after each refresh
says so. The demo shows the button disabled: its prices are invented.
