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

After a run of the PID-5 norm pipeline (analysis package `pid5-norms`, with
normpipe 1.0.0 and the script `R/14_age_year_intervals.R` for the intervals by
year of age):

```
python3 tools/prepare_pid5_norms.py <results/norms/compact> <results/norms_by_age/norm_tables_by_age.csv>
node tests/unit.mjs && Rscript tests/reference_from_r.R && node tests/compare_with_r.mjs
```

The tables `norms_<version>.csv` (overall and gender × age band) are taken over
unchanged. The norms by year of age (`norms_<version>_continuous.rds`) and their
integrated intervals (`norm_tables_by_age.csv`) are combined without loss into
`age_<version>.json`; the tool stops if a row is missing on either side. As a
table they would be too large, and separate files per age would reveal the age
and gender of the assessed person in the server logs through the requested
address. When the norms change, the expected values in `tests/unit.mjs` are
read again from the tables. `compare_with_r.mjs` compares only the scoring and
the choice of the reference group with `pid5_platform.R`, because the formr
platform still holds the norms of the submitted version.

The norms cover ages 20 to 85 (`age_groups.range` in `scales.json`). The
calculator accepts ages from 18: people aged 18 or 19 get the norms for age 20
or the band 20 to 34, people older than 85 those for age 85; the result notes
this.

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
