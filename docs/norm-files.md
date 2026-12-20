# Norm files

Every file `data/norms/<instrument>.json` (`format_version` 3) describes the
raw score of an instrument and one or more sets of norms. The calculator page
`calculators/<instrument>.qmd` embeds it with
`<div class="norm-calculator" data-instrument="<instrument>">`.

Every displayed text is German and has an English version in a field with the
suffix `_en` (see [languages.md](languages.md)).

## Raw score (`raw_score`)

`label`, `type` (`sum` for a sum score or `mean` for a mean), `items`,
`item_min`, `item_max`, `decimals`, `explanation`; `sum_min` and `sum_max`
where the items have different ranges (PDS-ICD-11: 0 to 32).

`polarity` sets the rating of T scores: `unipolar` (the default) rates only
high scores (from T 60 mildly, from 65 moderately, from 70 severely elevated);
`bipolar` is for scales on which low scores can stand out as well (CAMSQ) and
adds the mirrored bands (up to T 40 mildly, up to 35 moderately, up to 30
severely reduced) in the badge, the result table, and the T-scale graphic. A
scale in `raw_score.scales` can set its own `polarity`.

## Item entry (`raw_score.item_entry`)

- `blocks`: blocks of items with the same response format, each with `items`
  (numbers in the questionnaire) and `values` (range of the entry). `points`
  assigns a score to every entry, for example 2-1-0-1-2 for the bipolar items
  of the PDS-ICD-11; without `points` the entry itself counts.
- `reversed`: numbers of the reverse-scored items (min + max − entry).
- `subscales`: scales that the calculator reports as raw scores without norms
  (`id`, `name`, `items`, `type`, `decimals`).
- `note`: text above the entry fields; `example`: responses of the fictitious
  example person.

## Several normed scales (`raw_score.scales`)

Where one item entry gives several normed scales (CAMSQ: Self-Certainty and
Other-Certainty), `raw_score` holds the item entry and the fields that apply to
all scales: `type`, `items` (the number of items in the entry), `item_min`,
`item_max`, and `decimals`. `scales` lists the scales, each with `id`, `label`,
`items` (the numbers of its items in the questionnaire), and `explanation`; a
scale can give its own `type`, `decimals`, `item_min`, `item_max`, `sum_min`,
or `sum_max`. The calculator asks for the item responses once, or for one
score per scale, and reports a norm value for each scale.

A set of norms then gives its description, reference groups, groups, columns,
and the type of its interval once and holds the tables of each scale in
`scales.<id>`: `rows`, `percentile_ranks`, `extrapolated`, the `values` of the
interval, and `n_eff` (effective size per group id) where the effective group
sizes differ between the scales.

## Sets of norms (`sources`)

Every set of norms appears in the calculator as a choice, with a description
under "About the norms" and with its source in the result.

**Origin and description:** `id`, `title`, `short` (short reference),
`citation`, `location` (where the table is found), `sample`, `n`, `method`,
`note`. `type` is `published`, `common_metric`, or `normpipe`. `basis` selects
the explanatory text: `distribution` (observed distribution of the norm
sample), `model` (IRT model), `common_metric` (common metric), or `bayes`
(normpipe).

**Point value:** With `basis` `model` and `common_metric`, the T score is a
model-based estimate of the true score. For T scores from a distribution
(`distribution`, `bayes`), `percentile_rank` names the convention: `cumulative`
(proportion with the same or a lower raw score) or `midpoint` (proportion with
a lower raw score plus half the proportion with the same raw score);
`transformation: "linear"` marks linear T scores from mean and standard
deviation. The calculator takes the percentile rank in the result from
`percentile_ranks` (normpipe) or calculates it back from the T score through
the normal distribution; for linear T scores it gives none. The page
`norm-values.qmd` explains the types.

**Table:** `score` (`T` or `PR`), `score_decimals`, `reference_groups`
(`total`, `gender`, `age`, `gender_age`), `groups` (each with `id`, `name`,
`gender`, `age` as [from, to] with `null` for open, `n` or `n_eff`, optionally
its own `location`), `columns` (groups in the order of the table columns), and
`rows` (raw score, then one value per column; `null` where the table gives no
value). With `direction: "score_to_raw"` the table lists percentile ranks with
the corresponding raw scores (RFQ).

**Matching:** With `matching: "grid"` the table contains every possible raw
score. The calculator sets the unrounded value to the nearest possible value
(sum ÷ number of items) and takes the matching row. This is needed because
Table S4 of the common metric rounds means differently (3.625 appears there as
3.62) than the other norm tables.

**Interval:** At most one per set of norms, in `interval` with

- `type`: `individual` (confidence interval around the estimated true score
  with fixed norm values; the default) or `integrated` (also includes the
  uncertainty of the norm values),
- `format`: `bounds` (lower and upper bound per row) or `standard_error`
  (standard error per row, with `factor` for the conversion to T points and
  `z`),
- `level`, `values` (with `per_column: true` per row and group), and
  `explanation` (how the interval is calculated).

An interval that covers only the uncertainty of the norm value (norm band) is
not imported.

**Unavailable norms:** With `"available": false` and `reason`, a set of norms
appears grayed out with the reason.

Published tables are taken over unchanged; the calculator does not interpolate
but names the neighboring rows where there are gaps. New tables are secured in
`tests/norms.mjs` with samples from the printed table.

The factor 7.766 for the common metric is derived from Table S4: Across all 524
rows, T = 55.684 + 7.766 × theta holds (largest deviation 0.04 due to
rounding). The standard error in T points is therefore 7.766 × SE(theta).

## Importing norms from normpipe

[normpipe](https://github.com/jzpsych/normpipe) writes the norm tables of a run
to `norm_tables.csv` and the details of the run to `run_info.json`.
`tools/import_normpipe.py` turns them into a set of norms:

```
python3 tools/import_normpipe.py <run>/norm_tables.csv <run>/run_info.json \
    --instrument data/norms/<instrument>.json --version <version> --scale <scale> \
    --id <source-id> --citation "…" --insert
node tests/norms.mjs
```

`--version` and `--scale` select the table from `norm_tables.csv`. For an
instrument file with several normed scales, `--scale` is given once per scale,
with the ids of the scales in the file, which are those of normpipe
(`--scale self --scale other`); all scales are imported together from one run
and must have the same reference groups. The tool
takes over T scores, percentile ranks, the percentile-rank convention, the
interval level, and the effective group sizes, as well as one interval and the
flags for extrapolated values. The set of norms gets the fields `normpipe`
(version, scale, and raw score shift of the run) and `created_with`.

- `--interval` selects the interval: `integrated` (default,
  `T_int_lo`/`T_int_hi`), `individual` (with fixed norm values,
  `T_cond_lo`/`T_cond_hi`), or `none`. The norm band `T_lo`/`T_hi` is not
  imported.
- Reference groups by gender and age group are derived from the cells of
  normpipe.
- normpipe counts responses from 0; the raw scores are shifted to the range of
  the instrument, and both ends must match.
- `--title`, `--short`, `--location`, `--sample`, `--method`, and `--note`
  describe the set of norms in the calculator. Each of them needs its English
  version (`--title-en`, `--sample-en`, and so on); if one is missing, the tool
  stops. Only `--short-en` is optional, for short references that read
  differently in English. Title and method have a default in both languages.
- Without `--insert` the tool writes the set of norms to standard output, with
  `--output` to a file. `--help` lists all options.

How a run is produced from the raw data of a norm sample is shown in the folder
`norming/` with the IPO-16, the LPFS-BF 2.0, and the CAMSQ as examples (see
[norming/README.md](../norming/README.md)).
