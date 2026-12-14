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
- Nothing personal in the code (owner decision of 2026-12-14): no value, preference, plan, goal or rule of the owner.
  Every personal choice is a setting the user enters in Dados (`site/js/settings.js`), stored in the browser; the code
  holds only invented demo settings and public facts (tax law, ETF data). When porting a tab, classify each constant
  of the artifact as public fact or personal choice, and ask when unsure.
- Typography, option B: Instrument Sans for everything; titles and large figures at `font-stretch: 84%`, weight 600,
  letter-spacing -0.025em; tabular figures in every column of numbers.
- Layout: ink header with the total in lime; tabs as an underline in each tab's colour; strong colours in tiles and
  charts; thin lines instead of heavy borders. Splash and login on pale violet paper ("papel"), with the note that
  the portfolio's numbers stay in this browser.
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
