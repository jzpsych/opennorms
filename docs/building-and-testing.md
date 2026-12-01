# Building and testing

## Preview and build

```
quarto preview             # local preview of the German version with live reload
python3 tools/render.py    # builds _site/ in both languages (English under _site/en/)
```

`render.py` finds Quarto on the search path or through the environment
variable `QUARTO`. `quarto render` alone builds only the German version,
without the language switch and without the redirects from old addresses.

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
node tests/unit.mjs                 # PID-5 core, seconds, no R needed
node tests/norms.mjs                # norm files: structure, table values, item entry
node tests/normpipe.mjs             # import of normpipe norm tables (needs python3)
node tests/i18n.mjs                 # English texts of calculators and norm files complete
Rscript tests/reference_from_r.R    # reference cases from pid5_platform.R
node tests/compare_with_r.mjs       # JavaScript against R
node tests/site.mjs <address>       # built site in the browser
```

`tests/norms.mjs` checks every file in `data/norms/` for its structure, the
table values against samples read directly from the printed tables, and the
item entry against cases calculated by hand.

`reference_from_r.R` loads `pid5_platform.R` and the norm files from the GitHub
repository `jzpsych/pid5-norms-platform` by default; the first argument can
name a local `assets/` folder instead, the second the number of cases. It needs
R with the package `jsonlite`. Zero deviations are expected. When a raw score
lies exactly between two rows of a norm table (possible only with missing
items), the selected row depends on rounding details, in R even on the
processor architecture; such borderline cases are counted separately.

## Browser test

`tests/site.mjs` opens every page of the sitemap, German and English, and
the error page at widths of 1280 and 390 pixels. It reports

- script errors, console messages (including missing translations), and failed
  requests,
- requests to other servers, cookies, and browser storage,
- violations of WCAG 2.2 A/AA (axe-core),
- horizontal scroll bars, missing or duplicate main headings, dead links,
  missing link targets, and links to old addresses.

It checks that every page exists in both languages, declares its language, and
that the language switch leads to the same page in the other language, and it
searches English pages for German interface words. In every calculator it
enters the example values and evaluates every combination of norms, reference
group, and gender; item entry, quick entry, and total score entry must give
the same result. New pages and calculators are picked up from the sitemap.
Finally, it opens every old address from `tools/redirects.json` in both
languages and checks that it leads to the current page.

```
python3 tools/render.py
npm install --no-save --no-package-lock playwright@1.63.0 axe-core@4.10.2
npx playwright install chromium
(cd _site && python3 -m http.server 8000 --bind 127.0.0.1) &
node tests/site.mjs http://127.0.0.1:8000/
```
