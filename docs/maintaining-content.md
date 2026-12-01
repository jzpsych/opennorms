# Maintaining content

## New instrument page

Copy `_templates/instrument.qmd` to `instruments/<abbreviation>.qmd` and
`_templates/instrument.en.qmd` to `instruments/<abbreviation>.en.qmd` and fill
them in. The page appears in the list of instruments of both languages
automatically. The fields `abbreviation`, `area`, `origin`, `languages`, `norms`,
and `calculator` in the front matter fill the columns and filters of the list.

## New calculator

1. Create the norm file `data/norms/<instrument>.json` with the English
   fields (see [norm-files.md](norm-files.md)).
2. Copy an existing calculator page and its English sister to
   `calculators/<instrument>.qmd` and `calculators/<instrument>.en.qmd` and
   adapt them.
3. On the instrument page, set `calculator: "<instrument>"` in the front matter
   and add the button "Normwert berechnen" ("Calculate norm value").
4. Add the tile in `_calculator-tiles.qmd` and `_calculator-tiles.en.qmd`.
5. Add samples from the table to `tests/norms.mjs`.

## Moving or renaming a page

The site has no redirects: a page or file that moves is no longer found at its
old address, and links to it from elsewhere stop working. Choose addresses that
can stay, and update the links on the site itself; the browser test reports
every dead link.

## Updating the PID-5 norms

After a run of the PID-5 norm pipeline:

```
python3 tools/prepare_pid5_norms.py <folder-with-norms_*.csv-and-norms_*_age.rds>
node tests/unit.mjs && Rscript tests/reference_from_r.R && node tests/compare_with_r.mjs
```

The tables `norms_<version>.csv` are taken over unchanged. The age-specific
norms are converted losslessly to `age_<version>.json`: As a table they would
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
