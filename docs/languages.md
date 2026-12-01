# German and English versions

Every page `<name>.qmd` and every template `<name>.ejs` has an English sister
`<name>.en.qmd` or `<name>.en.ejs` in the same folder, including the included
parts such as `_kacheln-rechner.en.qmd` and `rechner/_hinweise.en.qmd`;
`assets/og-bild.en.png` is the English preview image. Only the error page
`404.qmd` is bilingual and exists once.

`werkzeuge/rendern.py` first builds the German version, then copies the project
into a temporary folder, puts the sister files in place of the German files
there, and builds the English version under `_site/en/` with
`quarto render --profile en`. The addresses stay the same
(`/instrumente/rfq.html` and `/en/instrumente/rfq.html`). The script then adds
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
  `js/englisch.js` gives the English version, with the same placeholders in
  curly braces. Where the same German text needs a different translation in one
  place, a keyword precedes it: `t("Skala|stark erhöht")` shows "stark erhöht"
  in German and has its own entry.
- In the norm files, every displayed text has its English version next to it
  with the suffix `_en` (`titel_en`, `stichprobe_en`, `name_en` of the groups,
  and so on). `kurz`, `zitation`, and `instrument` are mostly the same in both
  languages and need `_en` only where they differ.
- On English pages the PID-5 calculator exports CSV with a comma as separator
  and a decimal point.

## Test

`tests/sprache.mjs` checks that every text of the calculators is translated and
no dictionary entry is orphaned, that the norm files have all English fields,
and that `daten/pid5/texte_de.json` and `texte_en.json` have the same keys. If
a translation is still missing in the browser, the German text stays, and the
console reports it; the browser test counts that as an error.
