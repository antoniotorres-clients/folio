# Folio

Portfolio viewer for Trade Republic exports: [antoniotorres.eu/folio](https://antoniotorres.eu/folio/). Imported data
stays in the browser.

## Run and test

```sh
python -m http.server 8766 --bind 127.0.0.1 -d site
npm test
npm run test:browser
```

Requires Node 22 for the tests, and Chrome for the browser ones. Nothing to install.

## Licence

All rights reserved. See [LICENSE](LICENSE).
