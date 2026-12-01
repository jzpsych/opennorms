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
quarto preview                  # local preview of the German version with live reload
python3 werkzeuge/rendern.py    # builds _site/ in both languages (English under _site/en/)
node tests/einheit.mjs          # one of the test suites; see docs/building-and-testing.md
```

The calculators load their tables with `fetch()`, so the built site must be
opened through `quarto preview` or a web server, not as a file.

## Documentation

| Document | Content |
|---|---|
| [docs/building-and-testing.md](docs/building-and-testing.md) | building, publishing, the test suites, and the browser test |
| [docs/norm-files.md](docs/norm-files.md) | format of the norm files behind the calculators, and how to import norm tables from normpipe |
| [docs/languages.md](docs/languages.md) | how the German and English versions are built, and the translation conventions |
| [docs/maintaining-content.md](docs/maintaining-content.md) | adding an instrument page or a calculator, updating the PID-5 norms |
| [normierung/README.md](normierung/README.md) | computing norms from the raw data of a norm sample with [normpipe](https://github.com/jzpsych/normpipe) |

## Repository layout

Page sources are German and so are the names of folders and files. Every page
has an English sister file `<name>.en.qmd` next to it.

```
index.qmd                    home page
instrumente.qmd              list of instruments with filters (template: _listing-instrumente.ejs)
instrumente/                 one page per instrument; the front matter feeds the list
rechner/                     one page per norm calculator, index.qmd as overview, _hinweise.qmd with shared notes
normwerte.qmd                types of norm values and intervals, overview of all sets of norms
ueber.qmd, impressum.qmd, datenschutz.qmd, 404.qmd
                             about, legal notice, privacy policy, error page
_kacheln-rechner.qmd         calculator tiles for the home page and the overview
_vorlagen/                   template for new instrument pages
_quarto.yml                  shared site settings; _quarto-de.yml and _quarto-en.yml hold navigation and footer per language
assets/                      styles (portal.scss, rechner.css), icon, and preview images
js/                          calculators
  normen-kern.js               norm lookup (no page dependencies, also runs in Node)
  normrechner.js               interface of the norm calculators
  pid5-kern.js                 PID-5: scale scores, reference group, norm values
  pid5-laden.js                PID-5: loads scoring key, texts, and norm tables
  pid5-grafik.js               PID-5: profile charts as SVG
  pid5-rechner.js              PID-5: interface
  sprache.js                   page language; t() and feld() pick German or English texts
  englisch.js                  dictionary of the calculators: German text → English text
daten/
  normen/<instrument>.json     raw score, item entry, and sets of norms per instrument
  pid5/                        PID-5 scoring key (no item texts), result texts, norm tables (CC BY 4.0)
materialien/<instrument>/    questionnaires and accompanying material for download
normierung/<instrument>/     norms computed with normpipe: configuration, script, result tables (no raw data)
werkzeuge/                   build script (rendern.py) and tools for norm tables (Python standard library only)
tests/                       tests of the calculation code, comparison with R, browser test of the built site
.github/workflows/           checks on every pull request, publication to GitHub Pages from main
```

## License

The program code is under the MIT License. Norm tables, questionnaires, and
page texts have their own terms; see [LICENSE.md](LICENSE.md).
