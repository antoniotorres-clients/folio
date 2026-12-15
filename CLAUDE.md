# CLAUDE.md - Folio

Portfolio viewer for Trade Republic exports, published at `antoniotorres.eu/folio` next to Field, Bici and
Eco Viewer. It rebuilds the owner's claude.ai artifact "Carteira TR" with a calmer UI. See `README.md` for the layout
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
  gross rate less 28%, and the move to the Portuguese branch comes from Dados or the CSV's MIGRATION rows.
- Nothing personal in the code (owner decision of 2026-12-14): no value, preference, plan, goal or rule of the owner.
  Every personal choice is a setting the user enters in Dados (`site/js/settings.js`), stored in the browser; the code
  holds only invented demo settings and public facts (tax law, ETF data). When porting a tab, classify each constant
  of the artifact as public fact or personal choice, and ask when unsure.
- Design, direction "Nota" (owner decision of 2026-12-14, replacing option B): the visual language of banknotes and
  cheques, for calm and trust. Banknote paper and green ink (tokens at the top of `site/css/app.css`); Source Serif 4
  for titles and amounts, Source Sans 3 for the rest; running text of at least 16 px, WCAG AA, tabular figures in every
  column of numbers. Colour only where it means something: the three classes in muted greens, blue-grey and ochre,
  gains and losses, states. Thin rules instead of boxes; no shadow but the floating tip's.
- Layout: a rail on the left with the total in figures and in words (as on a cheque), the age of the data and the menu
  in four groups; under 1200 px a bar on top and the menu as a sheet. Each page has its own address (`#posicoes`), so
  the back button works, a title, one sentence of context, and links to the previous and the next page.
- Splash and login on security paper: a faint wavy tint, the name in serif over a short hairline, the line "Quanto é
  que o teu dinheiro vale?" (owner's choice of 2026-12-15, replacing "Os teus investimentos, vistos com clareza."); no
  drawing, no frame, no microprint. The login card says that the numbers stay in this browser; the address
  antoniotorres.eu/folio as an imprint at the foot. No antoniotorres.eu brand layer.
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
  part this browser keeps, never the login; not encrypted for now, and the page says so. A restore checks every part
  with the page's own checks, shows what the file has, then replaces everything (all or nothing). "Apagar tudo" removes
  every `money.*` key and the login. Neither exists in the demo. A new browser key must be added to `PARTS` in
  `site/js/backup.js`, or the backup and "Apagar tudo" miss it.
- Positions table: 9 columns (ticker, short name, ISIN and class share one cell; gain in euros and percent share
  another; units without trailing zeros; full name in the cell's title); cards on a phone.

- Name (owner decision of 2026-12-14): Folio, at `antoniotorres.eu/folio`, repository `antoniotorres-clients/folio`;
  first published as Money Viewer at `/money-viewer`, which the Worker redirects. Keep the browser keys `money.*` and
  the reference data type `money-viewer-referencia`: renaming them loses what browsers already keep.

## Hard rules

- No real portfolio data in the repository: no Trade Republic CSV, ISIN lots, units, deposits or prices of the owner,
  and none of the owner's settings (profile, plan, emergency fund, expenses).
  Examples and the demo use the invented portfolio only.
- No plain login credentials anywhere in the repository: only the salted hash in `site/js/config.js`.
- The page contacts no third party: fonts and scripts are local; the smoke test checks it.
- Global rules apply by ID. CLOSE-01 is the only closing block.
