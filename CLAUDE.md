# CLAUDE.md - Folio

Portfolio viewer for Trade Republic exports, at `antoniotorres.eu/folio`. Plain JavaScript, no build step, pt-PT only.

Layout, deployment, architecture and the reasons behind decisions are in the private `hub` repository, `docs/folio/`
(a sibling folder on the owner's machine). Read `decisions.md` there before changing behaviour, and record new decisions
there, never here: this repository is public and holds code only.

## Hard rules

- No real portfolio data and none of the owner's settings, anywhere in the repository. Examples and tests use the demo
  portfolio or fictional data only.
- No login credentials, API keys, admin codes or login keys in the repository: only the salted hashes in
  `site/js/config.js`.
- The browser contacts no third party and never sends units or amounts. The Worker calls only its allowlist.
- Every personal choice is a setting kept in the browser, never a value in the code.
- Never rename the browser keys `money.*` or the type `money-viewer-referencia`: browsers keep data under them. A new
  key is added to `PARTS` in `site/js/backup.js`.
- A change to a calculation, a source or a limit updates the "Ficha Técnica" page (`site/js/calculos.js`) too, and a new
  document its bibliography (`site/js/bibliografia.js`). The other pages keep no note on method or sources.
- `npm test` passes before any commit.
- Global rules apply by ID. CLOSE-01 is the only closing block.
