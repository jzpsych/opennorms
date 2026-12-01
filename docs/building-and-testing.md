# Building and testing

## Preview and build

```
quarto preview                  # local preview of the German version with live reload
python3 werkzeuge/rendern.py    # builds _site/ in both languages (English under _site/en/)
```

`rendern.py` finds Quarto on the search path or through the environment
variable `QUARTO`. `quarto render` alone builds only the German version,
without the language switch.

`_site/` can be copied to any web server; no server-side software is needed.
The calculators load their tables with `fetch()`. A single HTML file opened by
double-click therefore does not work; always open the site through
`quarto preview` or a web server.

## Publishing

The site is published on GitHub Pages by the workflow
`.github/workflows/check-and-deploy.yml`. Every pull request runs all checks
described below, including the browser test of the built site. After a merge
into `main` they run again; the site is published only when all of them pass.

## Tests

```
node tests/einheit.mjs                      # PID-5 core, seconds, no R needed
node tests/normen.mjs                       # norm files: structure, table values, item entry
node tests/normpipe.mjs                     # import of normpipe norm tables (needs python3)
node tests/sprache.mjs                      # English texts of calculators and norm files complete
Rscript tests/referenz_aus_r.R              # reference cases from pid5_platform.R
node tests/vergleich_mit_r.mjs              # JavaScript against R
node tests/klicktest.mjs <address>          # built site in the browser
```

`tests/normen.mjs` checks every file in `daten/normen/` for its structure, the
table values against samples read directly from the printed tables, and the
item entry against cases calculated by hand.

`referenz_aus_r.R` loads `pid5_platform.R` and the norm files from the GitHub
repository `jzpsych/pid5-norms-platform` by default; the first argument can
name a local `assets/` folder instead, the second the number of cases. It needs
R with the package `jsonlite`. Zero deviations are expected. When a raw score
lies exactly between two rows of a norm table (possible only with missing
items), the selected row depends on rounding details, in R even on the
processor architecture; such borderline cases are counted separately.

## Browser test

`tests/klicktest.mjs` opens every page of the sitemap, German and English, and
the error page at widths of 1280 and 390 pixels. It reports

- script errors, console messages (including missing translations), and failed
  requests,
- requests to other servers, cookies, and browser storage,
- violations of WCAG 2.2 A/AA (axe-core),
- horizontal scroll bars, missing or duplicate main headings, dead links, and
  missing link targets.

It checks that every page exists in both languages, declares its language, and
that the language switch leads to the same page in the other language, and it
searches English pages for German interface words. In every calculator it
enters the example values and evaluates every combination of norms, reference
group, and gender; item entry, quick entry, and total score entry must give
the same result. New pages and calculators are picked up from the sitemap.

```
python3 werkzeuge/rendern.py
npm install --no-save --no-package-lock playwright@1.63.0 axe-core@4.10.2
npx playwright install chromium
(cd _site && python3 -m http.server 8000 --bind 127.0.0.1) &
node tests/klicktest.mjs http://127.0.0.1:8000/
```
