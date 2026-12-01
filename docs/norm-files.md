# Norm files

Every file `daten/normen/<instrument>.json` (`formatversion` 2) describes the
raw score of an instrument and one or more sets of norms. The calculator page
`rechner/<instrument>.qmd` embeds it with
`<div class="normrechner" data-instrument="<instrument>">`.

The keys of the format are German. Every displayed text has an English version
in a field with the suffix `_en` (see [languages.md](languages.md)).

## Raw score (`rohwert`)

`bezeichnung` (label), `art` (`summe` for a sum score or `mittelwert` for a
mean), `items`, `item_min`, `item_max`, `dezimalen` (decimals), `erklaerung`
(explanation); `summe_min` and `summe_max` where the items have different
ranges (PDS-ICD-11: 0 to 32).

## Item entry (`itemeingabe`)

- `bloecke`: blocks of items with the same response format, each with `items`
  (numbers in the questionnaire) and `werte` (range of the entry). `punkte`
  assigns a score to every entry, for example 2-1-0-1-2 for the bipolar items
  of the PDS-ICD-11; without `punkte` the entry itself counts.
- `umgepolt`: numbers of the reverse-scored items (min + max − entry).
- `subskalen`: scales that the calculator reports as raw scores without norms
  (`id`, `name`, `items`, `art`).
- `hinweis`: text above the entry fields; `beispiel`: responses of the
  fictitious example person.

## Sets of norms (`quellen`)

Every set of norms appears in the calculator as a choice, with a description
under "About the norms" and with its source in the result.

**Origin and description:** `id`, `titel`, `kurz` (short reference),
`zitation`, `fundstelle` (where the table is found), `stichprobe` (sample),
`n`, `methode`, `hinweis` (note). `art` is `publiziert`, `gemeinsame_metrik`,
or `normpipe`. `grundlage` selects the explanatory text: `verteilung` (observed
distribution of the norm sample), `modell` (IRT model), `gemeinsame_metrik`
(common metric), or `bayes` (normpipe).

**Point value:** With `grundlage` `modell` and `gemeinsame_metrik`, the T score
is a model-based estimate of the true score. For T scores from a distribution
(`verteilung`, `bayes`), `prozentrang` names the convention: `kumulativ`
(proportion with the same or a lower raw score) or `mitte` (proportion with a
lower raw score plus half the proportion with the same raw score);
`transformation: "linear"` marks linear T scores from mean and standard
deviation. The calculator takes the percentile rank in the result from
`prozentraenge` (normpipe) or calculates it back from the T score through the
normal distribution; for linear T scores it gives none. The page
`normwerte.qmd` explains the types.

**Table:** `kennwert` (`T` or `PR`), `dezimalen_kennwert`, `bezugsgruppen`
(reference groups: `gesamt`, `geschlecht`, `alter`, `geschlecht_alter`),
`gruppen` (each with `id`, `name`, `geschlecht`, `alter` as [from, to] with
`null` for open, `n` or `n_eff`, optionally its own `fundstelle`), `spalten`
(groups in the order of the table columns), and `zeilen` (raw score, then one
value per column; `null` where the table gives no value). With
`richtung: "kennwert_zu_rohwert"` the table lists percentile ranks with the
corresponding raw scores (RFQ).

**Matching:** With `abgleich: "raster"` the table contains every possible raw
score. The calculator sets the unrounded value to the nearest possible value
(sum ÷ number of items) and takes the matching row. This is needed because
Table S4 of the common metric rounds means differently (3.625 appears there as
3.62) than the other norm tables.

**Interval:** At most one per set of norms, in `intervall` with

- `typ`: `individuell` (confidence interval around the estimated true score
  with fixed norm values; the default) or `integriert` (also includes the
  uncertainty of the norm values),
- `art`: `grenzen` (lower and upper bound per row) or `standardfehler`
  (standard error per row, with `faktor` for the conversion to T points and
  `z`),
- `niveau`, `werte` (with `je_spalte: true` per row and group), and
  `erklaerung` (how the interval is calculated).

An interval that covers only the uncertainty of the norm value (norm band) is
not imported.

**Unavailable norms:** With `"verfuegbar": false` and `grund`, a set of norms
appears grayed out with the reason.

Published tables are taken over unchanged; the calculator does not interpolate
but names the neighboring rows where there are gaps. New tables are secured in
`tests/normen.mjs` with samples from the printed table.

The factor 7.766 for the common metric is derived from Table S4: Across all 524
rows, T = 55.684 + 7.766 × theta holds (largest deviation 0.04 due to
rounding). The standard error in T points is therefore 7.766 × SE(theta).

## Importing norms from normpipe

[normpipe](https://github.com/jzpsych/normpipe) writes the norm tables of a run
to `norm_tables.csv` and the details of the run to `run_info.json`.
`werkzeuge/normpipe_uebernehmen.py` turns them into a set of norms:

```
python3 werkzeuge/normpipe_uebernehmen.py <run>/norm_tables.csv <run>/run_info.json \
    --instrument daten/normen/<instrument>.json --version <version> --skala <scale> \
    --id <source-id> --zitation "…" --einfuegen
node tests/normen.mjs
```

`--version` and `--skala` select the table from `norm_tables.csv`. The tool
takes over T scores, percentile ranks, the percentile-rank convention, the
interval level, and the effective group sizes, as well as one interval and the
flags for extrapolated values.

- `--intervall` selects the interval: `integriert` (default,
  `T_int_lo`/`T_int_hi`), `individuell` (with fixed norm values,
  `T_cond_lo`/`T_cond_hi`), or `keines` (none). The norm band `T_lo`/`T_hi` is
  not imported.
- Reference groups by gender and age group are derived from the cells of
  normpipe.
- normpipe counts responses from 0; the raw scores are shifted to the range of
  the instrument, and both ends must match.
- `--titel`, `--kurz`, `--fundstelle`, `--stichprobe`, `--methode`, and
  `--hinweis` describe the set of norms in the calculator. Each of them needs
  its English version (`--titel-en`, `--stichprobe-en`, and so on); if one is
  missing, the tool stops. Only `--kurz-en` is optional, for short references
  that read differently in English. Title and method have a default in both
  languages.
- Without `--einfuegen` the tool writes the set of norms to standard output.
  `--help` lists all options.

How a run is produced from the raw data of a norm sample is shown in the folder
`normierung/` with the IPO-16 as the example (see
[normierung/README.md](../normierung/README.md)).
