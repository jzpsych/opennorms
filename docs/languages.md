# German and English versions

Every page `<name>.qmd` and every template `<name>.ejs` has an English sister
`<name>.en.qmd` or `<name>.en.ejs` in the same folder, including the included
parts such as `_calculator-tiles.en.qmd` and `calculators/_notes.en.qmd`;
`assets/og-image.en.png` is the English preview image. Only the error page
`404.qmd` is bilingual and exists once.

`tools/render.py` first builds the German version, then copies the project
into a temporary folder, puts the sister files in place of the German files
there, and builds the English version under `_site/en/` with
`quarto render --profile en`. The addresses stay the same
(`/instruments/rfq.html` and `/en/instruments/rfq.html`). The script then adds
the language switch to the counterpart and `hreflang` links to every page and
merges the sitemaps. If a sister file is missing, it stops before the first
run.

## Conventions

- Questionnaire texts stay German. Response options are quoted in German with
  an English gloss in square brackets; whole German passages carry `lang="de"`.
  References stay unchanged.
- The legal notice and the privacy policy state that the German version is
  legally binding.
- The calculators write every displayed text as `t("German text")`;
  `js/en.js` gives the English version, with the same placeholders in
  curly braces. Where the same German text needs a different translation in one
  place, a keyword precedes it: `t("Skala|stark erhöht")` shows "stark erhöht"
  in German and has its own entry.
- In the norm files, every displayed text has its English version next to it
  with the suffix `_en` (`title_en`, `sample_en`, `name_en` of the groups,
  and so on). `short`, `citation`, and `instrument` are mostly the same in both
  languages and need `_en` only where they differ. `field(object, "title")` in
  `js/i18n.js` picks the version of the page language.
- The PID-5 calculator takes its result texts from `data/pid5/texts_de.json`
  and `texts_en.json` and the scale names from `labels` in
  `data/pid5/scales.json`.
- On English pages the PID-5 calculator exports CSV with a comma as separator
  and a decimal point.

## Test

`tests/i18n.mjs` checks that every text of the calculators is translated and
no dictionary entry is orphaned, that the norm files have all English fields,
that `data/pid5/texts_de.json` and `texts_en.json` have the same keys, and that
`scales.json` names every scale in both languages. If
a translation is still missing in the browser, the German text stays, and the
console reports it; the browser test counts that as an error.
