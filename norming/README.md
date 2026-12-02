# Computing norms with normpipe

For each instrument, this folder contains what is needed to compute norm tables
from the raw data of a norm sample with
[normpipe](https://github.com/jzpsych/normpipe) and to add them to the norm
calculator as a set of norms:

| File | Content |
|---|---|
| `<instrument>/<instrument>.yml` | configuration for normpipe: items, scale, reference groups, settings |
| `<instrument>/compute_norms.R` | reads the raw data, forms the norm sample, checks it, and calls normpipe |
| `<instrument>/data-source.md` | survey, sample, response rate, weighting, and variables |
| `<instrument>/population/` | population figures for the weighting, where the data set has no weights (CAMSQ) |
| `<instrument>/results/` | tables of the run behind the set of norms in the calculator: `norm_tables.csv`, `reliability.csv`, `run_info.json` |

Raw data and output folders do not belong in the repository. Raw data are
individual-level data, and the output folder contains them as well
(`reference_scores.rds` and `cache/`). `.gitignore` excludes
`norming/*/data/` and `norming/*/output/`. Only the three files named
above go into `results/`; they contain values per reference group, no
individual-level data.

## Requirements

R 4.2 or later, normpipe 1.0.0 or later, and `haven` for SPSS files:

```r
remotes::install_github("jzpsych/normpipe")
```

With the package `mirt` installed, normpipe calibrates the measurement model
with it; without `mirt` it uses its built-in estimator. `run_info.json` records
which estimator ran under `measurement_engine`. The results under `results/`
were computed with `mirt`. `jsonlite` is needed for the comparison with the
published tables and for the JSON output.

## IPO-16

```
Rscript norming/ipo16/compute_norms.R
```

By default the script reads `norming/ipo16/data/R21_BENECKE.SAV`; a first
argument names another SPSS or CSV file. The survey and its weights are
described in [`ipo16/data-source.md`](ipo16/data-source.md).

The script

1. forms the norm sample of Zimmermann et al. (2015): persons with at most two
   missing responses (*N* = 2,502; 1,330 women, 1,172 men),
2. checks that it yields the published norm tables: The T scores from the
   unweighted cumulative frequency distribution per gender and age group match
   all 486 values in `data/norms/ipo16.json`,
3. computes norm values with normpipe for the twelve groups by gender and age,
   for the total sample, and by year of age for each gender.

As in the publication, the IPO-16 mean is formed from the answered items when
at most two are missing. The defaults are the survey weight, midpoint
percentile ranks, and 1,000 bootstrap draws. The published tables were computed
without weights; with the weight, the norms refer to the population aged 14 and
over as the Mikrozensus (the German microcensus) describes it by household
size, age, gender, and federal state.

| Option | Effect |
|---|---|
| `--unweighted` | computes without the survey weight (variable `gewicht`) |
| `--cumulative` | percentile rank as P(X ≤ x), as in the published tables |
| `--quick` | 100 bootstrap draws, for trying out |
| `--check-only` | steps 1 and 2 only |

A second argument names the output folder (default
`norming/ipo16/output`).

## LPFS-BF 2.0

```
Rscript norming/lpfs-bf/compute_norms.R
```

By default the script reads `norming/lpfs-bf/data/REP_29_LPFS_BSI_ACE.sav`; a
first argument names another SPSS or CSV file. The survey and its weight are
described in [`lpfs-bf/data-source.md`](lpfs-bf/data-source.md); the meaning of
the weight is provisional there.

The script

1. forms the norm sample of Spitzer et al. (2021): persons with complete
   responses and a known age (*N* = 2,470; 1,237 women, 1,233 men),
2. checks that it yields the published norm tables: The group sizes and the T
   scores from the unweighted cumulative frequency distribution, in total, per
   gender, and per gender and age group, match all 469 values in
   `data/norms/lpfs-bf.json`,
3. computes norm values with normpipe for the fourteen groups by gender and
   age, for the total sample, and by year of age for each gender.

For normpipe, the sample leaves out the one person without a weight (*N* =
2,469), and the age groups follow the age on the day of the interview; the
published age groups follow the age reached in 2020. The defaults and options
are the same as for the IPO-16, and a second argument names the output folder
(default `norming/lpfs-bf/output`).

## CAMSQ

```
Rscript norming/camsq/compute_norms.R
```

By default the script reads
`norming/camsq/data/JACUL_CAMSQ_Demografie_N1010.csv`; a first argument names
another CSV file. The survey, the sample, and the weighting are described in
[`camsq/data-source.md`](camsq/data-source.md); the survey is not yet
published, and there is no citable source for the data yet.

The script

1. checks the data set against the figures of its documentation: *N* = 1,010,
   the counts by gender and school-leaving qualification, mean and standard
   deviation of both scales, and their correlation,
2. forms the norm sample: persons aged 18 to 70 (*N* = 1,008; 520 women, 488
   men),
3. rakes the sample to two margins of the Federal Statistical Office in
   `camsq/population/`: age group × gender (population on December 31, 2021)
   and age group × school-leaving qualification (Mikrozensus 2022),
4. computes norm values with normpipe for Self-Certainty and Other-Certainty,
   for six age groups, for the total sample, and by year of age.

The defaults are the weights from step 3, midpoint percentile ranks, and 1,000
bootstrap draws. Both scales go into one norm file with one item entry,
`data/norms/camsq.json` (see
[docs/norm-files.md](../docs/norm-files.md#several-normed-scales-raw_scorescales)).

| Option | Effect |
|---|---|
| `--unweighted` | computes without weights |
| `--no-education` | weights by age group and gender only |
| `--no-straightliners` | leaves out the 20 persons with the same response on all 20 items |
| `--cumulative` | percentile rank as P(X ≤ x) |
| `--quick` | 100 bootstrap draws, for trying out |
| `--check-only` | steps 1 to 3 only |

A second argument names the output folder (default `norming/camsq/output`).

## Output

| File | Content |
|---|---|
| `norm_tables.csv` | per reference group and mean: percentile rank and T score with norm band, interval with fixed norm values (`T_cond_lo`, `T_cond_hi`), integrated interval (`T_int_lo`, `T_int_hi`), effective group size |
| `norm_tables_continuous.csv` | norms per gender and year of age |
| `compact/`, `json/` | compact tables and JSON norm file |
| `reliability.csv` | marginal reliability of the measurement model |
| `run_info.json` | versions and settings of the run |

## Adding the norms to the calculator

At the end, each script prints the call of `tools/import_normpipe.py` that
enters a set of norms in `data/norms/<instrument>.json` from `norm_tables.csv`
and `run_info.json` (see
[docs/norm-files.md](../docs/norm-files.md#importing-norms-from-normpipe)). For
the norms in the calculator, first copy `norm_tables.csv`, `reliability.csv`,
and `run_info.json` to `norming/<instrument>/results/` and call the tool with
these files; `node tests/norms.mjs` then checks that calculator and table
agree. If a new run differs in sample or settings, also adapt the texts on the
calculator page, the instrument page, and the overview in `norm-values.qmd`,
each with its English sister.

## Another instrument

Create a folder, write the configuration following
`vignette("instrument-config", package = "normpipe")`, and use one of the
scripts as a template: Adapt the columns of the data set, the rule for the sample, the
reference groups, and, where published tables exist, the comparison with them.
