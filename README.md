# Open Norms

Source of [opennorms.org](https://opennorms.org): norm calculators for
psychological questionnaires with openly documented norms, and a page for each
instrument with its sources, materials, and norms. The site covers fifteen
instruments of personality assessment and has calculators for the PID-5 (with
PID-5-SF, PID5BF+M, and PID-5-BF), IPO-16, LPFS-BF 2.0, SEFP-S, SASPD,
PDS-ICD-11, and RFQ-6.

The site is a static [Quarto](https://quarto.org) website in German, with an
English version under `/en/`. All calculations run in the browser. There is no
server code, no database, no cookies, and no requests to third-party servers.

## Quick start

```
quarto preview             # local preview of the German version with live reload
python3 tools/render.py    # builds _site/ in both languages (English under _site/en/)
node tests/unit.mjs        # one of the test suites; see docs/building-and-testing.md
```

The calculators load their tables with `fetch()`, so the built site must be
opened through `quarto preview` or a web server, not as a file.

## Documentation

| Document | Content |
|---|---|
| [docs/building-and-testing.md](docs/building-and-testing.md) | building, publishing, the test suites, and the browser test |
| [docs/norm-files.md](docs/norm-files.md) | format of the norm files behind the calculators, and how to import norm tables from normpipe |
| [docs/languages.md](docs/languages.md) | how the German and English versions are built, and the translation conventions |
| [docs/maintaining-content.md](docs/maintaining-content.md) | adding an instrument page or a calculator, moving a page, updating the PID-5 norms |
| [norming/README.md](norming/README.md) | computing norms from the raw data of a norm sample with [normpipe](https://github.com/jzpsych/normpipe) |

## Repository layout

Every page has an English sister file `<name>.en.qmd` next to it. The German
version is published at the root of the site, the English version under `/en/`.

```
index.qmd                  home page
instruments.qmd            list of instruments with filters (template: _listing-instruments.ejs)
instruments/               one page per instrument; the front matter feeds the list
calculators/               one page per norm calculator; index.qmd is the overview, _notes.qmd the shared notes
norm-values.qmd            types of norm values and intervals, overview of all sets of norms
about.qmd, legal-notice.qmd, privacy.qmd, 404.qmd
_calculator-tiles.qmd      calculator tiles for the home page and the overview
_templates/                template for new instrument pages
_quarto.yml                site settings; _quarto-de.yml and _quarto-en.yml hold navigation and footer per language
assets/                    styles (portal.scss, calculator.css), icon, and preview images
js/
  norms-core.js            norm lookup (no page dependencies, also runs in Node)
  norm-calculator.js       interface of the norm calculators
  pid5-core.js             PID-5: scale scores, reference group, norm values
  pid5-load.js             PID-5: loads scoring key, texts, and norm tables
  pid5-chart.js            PID-5: profile charts as SVG
  pid5-calculator.js       PID-5: interface
  i18n.js                  page language; t() and field() pick German or English texts
  en.js                    dictionary of the calculators: German text → English text
data/
  norms/<instrument>.json  raw score, item entry, and sets of norms per instrument
  pid5/                    PID-5 scoring key (no item texts), result texts, norm tables (CC BY 4.0)
materials/<instrument>/    questionnaires and accompanying material for download
norming/<instrument>/      norms computed with normpipe: configuration, script, result tables (no raw data)
tools/                     build script, redirects from old addresses, tools for norm tables (Python standard library only)
tests/                     tests of the calculation code, comparison with R, browser test of the built site
.github/workflows/         checks on every pull request, publication to GitHub Pages from main
```

## License

The program code is under the MIT License. Norm tables, questionnaires, and
page texts have their own terms; see [LICENSE.md](LICENSE.md).
