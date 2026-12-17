# CLAUDE.md - Folio

Portfolio viewer for Trade Republic exports, published at `antoniotorres.eu/folio` next to Field, Bici and
Eco. It rebuilds the owner's claude.ai artifact "Carteira TR" with a calmer UI. See `README.md` for the layout
and commands. This repository is public and holds code only.

## Decisions

- Owner decisions of 2026-12-14: a repository of its own; an invented portfolio for the demo plus the CSV import,
  never the real data embedded in the artifact; everything in the artifact (11 tabs: Resumo, Posições, Risco,
  Histórico, Evolução, Plano, Projeção, Fiscalidade, Calendário, Recomendações, Dados); a demo link with a guided
  visit; pt-PT only.
- For the same data the page gives the same numbers as the artifact: its calculations are ported, not redesigned.
  Exceptions, where the artifact is wrong (owner decision of 2026-12-15, after the calculations audit): the CSV import
  takes every row as amount + fee + tax (sales gross, interest and dividends net of tax, card top-ups and other movements
  of the account as money put in), amounts round to the cent as decimals, the account in the projections earns its own
  gross rate less 28%, and the move to the Portuguese branch comes from Dados or the CSV's MIGRATION rows. Since
  2026-12-16 (owner's order, after the second audit) the plan's execution too: `planExec` compares each class with what
  the plan foresaw month by month (phase 1, or the split by the targets), and the month under way counts only once its
  buy shows.
  The same day, the tax of a total sale today in Fiscalidade: what the sale adds to the year's tax, with the sales already
  made that year (a loss realised earlier lowers it).
- Nothing personal in the code (owner decision of 2026-12-14): no value, preference, plan, goal or rule of the owner.
  Every personal choice is a setting the user enters in Dados (`site/js/settings.js`), stored in the browser; the code
  holds only invented demo settings and public facts (tax law, ETF data). When porting a tab, classify each constant
  of the artifact as public fact or personal choice, and ask when unsure.
- Design, direction "Nota" (owner decision of 2026-12-14, replacing option B): the visual language of banknotes and
  cheques, for calm and trust. Banknote paper and green ink (tokens at the top of `site/css/app.css`); Source Serif 4
  for titles and amounts, Source Sans 3 for the rest; running text of at least 16 px, WCAG AA, tabular figures in every
  column of numbers. Colour only where it means something: the three classes in muted greens, blue-grey and ochre,
  gains and losses, states. Thin rules instead of boxes; no shadow but the floating tip's.
- Type scale (owner decision of 2026-12-15): seven sizes, the `--fs-*` tokens at the top of `app.css` (13, 15, 16, 17,
  19, 21 and 30 px); every font size uses one of them, except the brand, the page titles and the labels inside the
  charts. A state is a pill only on a row (a table, a band of the profile); elsewhere it is a word in its colour.
- Layout: a rail on the left with the total in figures and in words (as on a cheque), the age of the data and the menu
  in four groups; under 1200 px a bar on top and the menu as a sheet. Each page has its own address (`#posicoes`), so
  the back button works, a title, one sentence of context, and links to the previous and the next page.
- Splash and login on security paper: a faint wavy tint, the name in serif over a short hairline, the line "Quanto vale
  o meu dinheiro?" (owner's choice of 2026-12-15, replacing "Quanto é que o teu dinheiro vale?"); no
  drawing, no frame, no microprint. The login card says that the numbers stay in this browser; the address
  antoniotorres.eu/folio as an imprint at the foot. No antoniotorres.eu brand layer.
- Demo and its guided visit (owner decision of 2026-12-17, demo-tour): the splash offers the demo as a second way in,
  after "ou", an outlined button "Ver a demonstração" the size of Entrar, under the login card. The demo opens with a
  visit of eight stops (`site/js/visita.js`, keeps nothing): a card docked at the foot of the
  page, as the stub of a cheque, which floats and so takes the tip's shadow, and a thin ring in the ink around the
  block of each stop; nothing darkens the page. It can be skipped and seen again from the rail ("Rever a visita");
  "Sair da demonstração" is in the rail, at the last stop and, on a narrow screen, in a band at the top of the page.
  `tests/visita.test.mjs` checks that every stop, block and control named exists.
- First visit of a login (owner decision of 2026-12-17, first-visit-tour): the same card and ring, six stops (`PRIMEIRA`
  in `visita.js`): the total and the eye, the menu's four areas, Resumo (within the profile), Risco (a strong fall),
  Fiscalidade (the tax of a sale), Dados (import the extract every month); a short title and one sentence each. It
  opens when the setup that opened by itself closes, whatever way it closes (even "Agora não", with no CSV), never
  from the setup opened in Perfil; so it keeps nothing of its own: the setup's mark `money.setup.v1` stops it, and
  "Apagar tudo" brings both back. Browsers that already had data do not get it by themselves. Without a portfolio the
  first stop adds "Ainda sem dados teus" and the stops light each page's empty note; with one there is no note. The
  setup's last button then says "Abrir o Folio". It can be skipped; the last stop has only "Anterior" and "Concluir",
  which goes back to Resumo, or without a portfolio stays on Dados with the focus on the CSV button. Seen again from
  Definições only ("Visita guiada", first section; not the rail, which must fit a laptop); not in the demo.
- First entry without cuts (owner decision of 2026-12-17, smooth-first-login): the setup that opens by itself opens at
  once, under the splash, which fades onto it; the page never shows between the login and the setup. The setup fades in
  and out and each step fades in, opacity only (`sufade` in `app.css`). A CSV brought in the setup's first step starts
  a quiet refresh (`doRefresh({ calado: true })` in `main.js`: no report, the age of the prices says how it went), so
  that the first visit opens on today's total: closing the setup that opened by itself waits for it at most 8 s, the
  button pressed saying "A atualizar os preços…"; a login without access, or a refresh that fails, opens at once on the
  CSV's total with the date of its prices. The total the setup covered counts up as the setup fades.
- Definições (owner decision of 2026-12-14): a 12th page in the menu, under Dados, with its own address
  (`#definicoes`), for how the page behaves in this browser; the investment preferences stay in Dados. App settings are
  kept under `money.app.v1` (`site/js/app-settings.js`), apart from the preferences, because the theme and the login
  are read before anyone is in; the defaults keep the page as before, except the theme, dark by default (owner
  decision of 2026-12-15; a theme chosen in Definições is kept). Theme: light, dark or the device's; the dark one
  is the same tokens with other values (`html[data-theme="dark"]` in `app.css`), set by the head script of
  `index.html` before the page shows.
- Hiding the amounts (owner decision of 2026-12-14): the eye next to the total, or Definições, turns the amounts in
  euros and the units into •••; percentages stay. It is a pass over the drawn text (`site/js/mask.js`), not a change in
  the formatting, so the calculations and the parity are untouched. Units in tables are marked `data-mask`; public
  figures that are not the user's can be left visible with `data-nomask`. New text with an amount needs nothing as
  long as the amount ends in €, "mil" or "un.".
- Login modes (owner decision of 2026-12-14): remembered in this browser (the default, as before), asked on every
  visit (the hash in sessionStorage), or locked after 5, 15, 30 or 60 minutes without use (`money.seen`, shared by
  the tabs). The page says the login only keeps passers-by out. The demo has no login: the choices show, disabled.
- Backup and "Apagar tudo" (owner decision of 2026-12-14): one JSON file of type `folio-copia` with every `money.*`
  part this browser keeps, never the login nor its key to the server; not encrypted for now, and the page says so. A restore checks every part
  with the page's own checks, shows what the file has, then replaces everything (all or nothing). "Apagar tudo" removes
  every `money.*` key and the login. Neither exists in the demo. A new browser key must be added to `PARTS` in
  `site/js/backup.js`, or the backup and "Apagar tudo" miss it.
- Refresh (owner decision of 2026-12-15): a refresh icon beside the total, next to the eye (and in the phone bar),
  brings today's prices and the ECB deposit rate, through the page's own Worker (`/folio/api/atualizar`), which holds
  the EODHD key and answers only to a key derived from a login allowed on it (owner decision of 2026-12-17,
  reference-from-worker: nobody types a code; see Reference data from the Worker). Sources: EODHD free plan (Xetra
  first, quotes 15 to 20 min late) and the ECB data API; no Yahoo, no justETF scraping (its terms forbid automated
  requests). The Worker keeps each quote until the day's close (17:55 in Frankfurt), then until the next opening, so an
  ETF costs at most two EODHD calls a day whoever refreshes (owner decision of 2026-12-17). The movements stay
  manual (the CSV), and the report says so. The box that had Claude in Chrome
  collect justETF data left Recomendações (owner decision of 2026-12-15, setup-polish): justETF's terms forbid
  programs that make automated price inquiries. A quote that jumps more than 30% from
  a price of the last 30 days is left out. The account's rate either follows the ECB deposit rate (setting `conta.bce`, chosen in
  the setup or in Dados; each refresh then brings the new rate into it, and the setup asks the Worker for the rate alone,
  with no ETF) or is a rate the user types (owner decision of 2026-12-17, account-rate-and-balance, replacing "the ECB
  rate only fills the field when the user asks"). Dados has no balance check (same decision). The demo shows the button disabled. No line under the total: the menu must fit a laptop (owner's
  choice of 2026-12-15, variant A), so the state is in the button's name and tip, and the age of the prices carries
  the time. "Atualizar com o CSV" became "Importar o CSV".
- Evolução at market value (owner decision of 2026-12-15, evolucao-mercado): the refresh also asks the Worker for the
  monthly closes Evolução lacks, per ETF held at the end of a whole month of the last 12 (EODHD's free plan), at most
  10 ETFs a call and once a month per ETF; they are kept in `money.mkt.v1` (`fechos`, `pedidos`), so the history grows
  past the year. A month is at market value only with the close of every ETF held (real close, not adjusted, times the
  units of that day); otherwise the whole month stays at cost, marked. The table adds "Face aos depósitos"; with no
  closes the page is as before. The demo has invented closes for the last 12 whole months.
- Wealth outside Trade Republic (owner decision of 2026-12-15, data-gaps): lines written in Dados (name, type, value,
  date of the value; at most 12; debts as positive values) and the monthly saving, in the settings (`fora`, `poupanca`;
  `site/js/fora.js`). They never enter the profile, the bands or the projections, which measure the Trade Republic
  portfolio only. Resumo shows the net worth ("Património líquido", since "Património total" names the Trade Republic
  total), with and without the house and the mortgage; an account marked as the emergency fund takes the fund off the
  Trade Republic account in Resumo and Risco; Risco gives the loss against the net worth (the fall applies to the
  Trade Republic shares only); Plano compares the monthly plan with the saving. With no line written, every page gives
  what it gave before (the parity harness compares the demo without them).
- Tax check (owner decision of 2026-12-15, data-gaps): in Dados, the figures of the Trade Republic tax report per year
  (interest of the German entity, code E21; the sales' realisation and acquisition with costs) and the year's taxable
  income (settings `relatorio`, `rendimento`). Fiscalidade compares each figure with the CSV (it matches within 5
  cents; the report prevails) and decides the mandatory aggregation rule for the year's balance of the lots under 365
  days (the sales already made plus a sale today), with the top bracket of the year; the income typed leaves out the
  gains on ETFs. The points of "A confirmar" in Calendário (migration dates, the tax column, the
  German account after the move) each get a "Confirmado" button, kept with the date in `confirmados`; confirming
  changes no calculation (the tax column stays an acquisition cost until the owner says otherwise).
- Setup and Perfil (owner decision of 2026-12-15, profile-setup): on the first login with nothing kept in this browser
  (no portfolio, no settings, no `money.setup.v1`), a setup in six steps builds the profile: Carteira (the CSV, with
  the export path), Objetivo, Perfil, Reserva, Plano, Hábitos. The seventh, Ligações (the refresh code), left on
  2026-12-17 (reference-from-worker): the login is the access.
  Answers come from lists, amounts with "Outro valor"; each step is saved when the user goes on, can be left for later
  (the page says what is missing and where to set it) and starts from what is kept, then from what the CSV says; it
  never erases. No panel beside the questions (owner decision of 2026-12-15, setup-polish): the bar of steps and
  "Passo n de 6" give the progress; the end, and the Perfil page, show the profile in words as a statement, one row a
  part, with what is missing and a link to each. Perfil is a 13th page, first in
  "Plano e futuro", with the count of parts in the menu while some are missing; the "missing" notes of Plano, Projeção,
  Calendário and Recomendações link to it. The suggestion (`site/js/sugestao.js`) is the more careful of the horizon
  and the drop accepted, a goal with a date one level lower, among five model profiles approved by the owner and shown
  as indicative, not advice; the objective and the horizon (setting `sobre`) feed only the suggestion. A reserve kept
  in the Trade Republic account above the account's target raises it and takes the difference from the defensive class
  (a profile of one's own only gets a warning). The monthly contribution suggested from the CSV counts only buys of
  an ETF that recur at about the same amount in 3 of the last 6 months (`mensalDe`). The keys stay Worker secrets:
  the setup asks for none. The demo never opens the setup by itself and keeps nothing.
- ETF base of Recomendações (owner decision of 2026-12-15, etf-base): the first base is built on the owner's machine
  by `tools/etf-base.mjs`, never by the page. TER, use of profits and replication from the Xetra ETF list
  (Deutsche Börse, downloaded by hand); returns, volatility and drawdowns computed by Folio from Alpha Vantage's weekly
  adjusted Xetra closes (free key, 25 calls a day, the whole history in one call per ETF; owner's choice of
  2026-12-15: free sources only, the paid EODHD month was rejected);
  category, focus, size, launch, holdings, top 10 and US weight from fichas written by hand from the issuers'
  factsheets, the first ones taken from the justETF base of 2026-11-26 and marked so. Each ETF carries the source and
  date of its figures, shown in its tip. Inputs and runs in `site/data/etf/` (git-ignored); the base reaches the
  browsers through the Worker (`tools/etf-base.mjs publicar`; see below). No justETF scraping. No monthly collection by hand (owner decision of 2026-12-16):
  after each month's end the Worker renews the returns and risk by itself. A Cron Trigger runs it once an hour; each
  run asks Alpha Vantage for one ETF (secret `ALPHAVANTAGE_KEY`), computes with the same code as the tool (the
  figures live in `worker/site.js`) and keeps them in KV (binding `FOLIO_KV`), for the ISINs and symbols of the base
  published. The login and each refresh bring the month's figures once every ETF has them; the page writes them into
  the base it keeps. The Xetra list and the fichas change rarely and stay manual: the owner publishes the base again.
- Reference data from the Worker (owner decision of 2026-12-17, reference-from-worker): a login allowed on the server
  gets prices, Histórico and Recomendações, with nothing to import nor any code to type. Only the owner's login is
  allowed (owner decision of 2026-12-17, servidor-so-dono): the EODHD terms forbid sharing the data and Alpha Vantage
  counts letting others access them as commercial use. The restriction is the secret `FOLIO_ACESSOS` holding the
  owner's key hash alone, never a name or a rule in the code; any other login gets 401, and the page says that this
  login does not get the server's data and that prices can be typed in Dados (`SEM_ACESSO` in `site/js/refresh.js`),
  never only "log in again". The login derives a key
  (`accessKey`, SHA-256 of `folio-acesso`, the user in lower case and the password), kept beside the login in
  `money.acesso`, never in the backup; the Worker keeps only the hash of each key (secret `FOLIO_ACESSOS`, from
  `tools/login-hash.mjs`) and refuses any other with 401. A browser with the old login but no key is asked to log in
  again. `/folio/api/referencia`: `PUT` by the owner with the admin code (`FOLIO_TOKEN`, now only that) publishes the
  ETF base and the Histórico series; `POST` by an allowed login gives each part only when its version is newer. Histórico renews by itself after
  each month's end: Curvo Backtest's MCP server (`get_series`, in euros) for the index series and the long history,
  Eurostat for Portugal's HICP, one call per hourly run once the ETF figures are done, a source tried at most once a
  day; the month joins only when every series has it.
- Como se calcula (owner decision of 2026-12-17, ficha-tecnica): a 14th page, last in the menu (`#calculos`,
  `site/js/calculos.js`), the same for everyone. Each page with numbers in plain pt-PT: what it shows, how it is
  calculated, a worked example and its limits; the examples are computed from the demo by the pages' own functions,
  never written by hand (`tests/calculos.test.mjs` checks them on several dates); where the demo has no data
  (Histórico, Recomendações) the example says it uses round or invented numbers. Each source: what it gives, who it is,
  why it can be trusted, its limits and how often Folio asks, as checked on the source's own pages on `VERIFICADO`. It
  names no source's address (the smoke test) and is never masked (`data-nomask`). A change to a calculation, a source
  or a limit updates this page in the same change, and `VERIFICADO` when the limits are checked again.
- Positions table: 9 columns (ticker, short name, ISIN and class share one cell; gain in euros and percent share
  another; units without trailing zeros; full name in the cell's title); cards on a phone.

- Name (owner decision of 2026-12-14): Folio, at `antoniotorres.eu/folio`, repository `antoniotorres-clients/folio`;
  first published as Money Viewer at `/money-viewer`, which the Worker redirects. Keep the browser keys `money.*` and
  the reference data type `money-viewer-referencia`: renaming them loses what browsers already keep.

## Hard rules

- No real portfolio data in the repository: no Trade Republic CSV, ISIN lots, units, deposits or prices of the owner,
  and none of the owner's settings (profile, plan, emergency fund, expenses).
  Examples and the demo use the invented portfolio only.
- No plain login credentials anywhere in the repository: only the salted hashes in `site/js/config.js`.
- The browser contacts no third party: fonts and scripts are local, and the refresh button talks only to the
  page's own address. Only the Worker calls outside, and only its allowlist (`eodhd.com`, `data-api.ecb.europa.eu`,
  `www.alphavantage.co`, `curvo.eu`, `ec.europa.eu`); the browser sends it ISINs, tickers and the versions of the
  reference data it keeps, never units or amounts. The one exception is the
  owner's local data tool, `tools/etf-base.mjs`, which asks Alpha Vantage (`alphavantage.co`) for ETF closes by
  symbol, with the owner's free key from the environment or typed, never written (its `publicar` talks only to the
  page's own Worker, with the admin code typed). No API key, admin code or login key in the repository: they are
  Worker secrets (`EODHD_KEY`, `ALPHAVANTAGE_KEY`, `FOLIO_TOKEN`, `FOLIO_ACESSOS`, the last holding only hashes). The
  Worker's KV holds only the published ETF base and Histórico series (public third-party figures), the ETF base's
  ISINs and symbols, the figures it computes and the state of its tasks. The smoke test and the Worker tests check this.
- Global rules apply by ID. CLOSE-01 is the only closing block.
