# Maintaining content

## New instrument page

Copy `_vorlagen/instrument.qmd` to `instrumente/<short-name>.qmd` and
`_vorlagen/instrument.en.qmd` to `instrumente/<short-name>.en.qmd` and fill
them in. The page appears in the list of instruments of both languages
automatically.

## New calculator

1. Create the norm file `daten/normen/<instrument>.json` with the English
   fields (see [norm-files.md](norm-files.md)).
2. Copy an existing calculator page and its English sister to
   `rechner/<instrument>.qmd` and `rechner/<instrument>.en.qmd` and adapt them.
3. On the instrument page, set `rechner: "<instrument>"` in the front matter
   and add the button "Normwert berechnen" ("Calculate norm value").
4. Add the tile in `_kacheln-rechner.qmd` and `_kacheln-rechner.en.qmd`.
5. Add samples from the table to `tests/normen.mjs`.

## Updating the PID-5 norms

After a run of the PID-5 norm pipeline:

```
python3 werkzeuge/normen_vorbereiten.py <folder-with-norms_*.csv-and-norms_*_age.rds>
node tests/einheit.mjs && Rscript tests/referenz_aus_r.R && node tests/vergleich_mit_r.mjs
```

The tables `norms_<version>.csv` are taken over unchanged. The age-specific
norms are converted losslessly to `alter_<version>.json`: As a table they would
be too large, and separate files per age would reveal the age and gender of the
assessed person in the server logs through the requested address.

## PID-5 calculator

- Item responses are entered by their number in the questionnaire; the
  calculator contains no item texts (rights of the American Psychiatric
  Association). The list of the items with the highest endorsement gives number
  and scale.
- Sum scores are required fields. With the coding 1 to 4, the calculator
  reports sums below the number of answered items as an error instead of
  silently setting them to 0.
- German pages show numbers with a decimal comma. Intervals are shown as lower
  and upper bound, and percentile ranks as in the other calculators.
- In addition: an example person to try out, quick entry of a string of digits,
  and export of the table as CSV.
