# Computing norms with normpipe

For each instrument, this folder contains what is needed to compute norm tables
from the raw data of a norm sample with
[normpipe](https://github.com/jzpsych/normpipe) and to add them to the norm
calculator as a set of norms:

| File | Content |
|---|---|
| `<instrument>/<instrument>.yml` | configuration for normpipe: items, scale, reference groups, settings |
| `<instrument>/normen_berechnen.R` | reads the raw data, forms the norm sample, checks it, and calls normpipe |
| `<instrument>/data-source.md` | survey, sample, response rate, weighting, and variables |
| `<instrument>/ergebnis/` | tables of the run behind the set of norms in the calculator: `norm_tables.csv`, `reliability.csv`, `run_info.json` |

Raw data and output folders do not belong in the repository. Raw data are
individual-level data, and the output folder contains them as well
(`reference_scores.rds` and `cache/`). `.gitignore` excludes
`normierung/*/daten/` and `normierung/*/ausgabe/`. Only the three files named
above go into `ergebnis/`; they contain values per reference group, no
individual-level data.

## Requirements

R 4.2 or later, normpipe 1.0.0 or later, and `haven` for SPSS files:

```r
remotes::install_github("jzpsych/normpipe")
```

With the package `mirt` installed, normpipe calibrates the measurement model
with it; without `mirt` it uses its built-in estimator. `run_info.json` records
which estimator ran under `measurement_engine`. The results under `ergebnis/`
were computed with `mirt`. `jsonlite` is needed for the comparison with the
published tables and for the JSON output.

## IPO-16

```
Rscript normierung/ipo16/normen_berechnen.R
```

By default the script reads `normierung/ipo16/daten/R21_BENECKE.SAV`; a first
argument names another SPSS or CSV file. The survey and its weights are
described in [`ipo16/data-source.md`](ipo16/data-source.md).

The script

1. forms the norm sample of Zimmermann et al. (2015): persons with at most two
   missing responses (*N* = 2,502; 1,330 women, 1,172 men),
2. checks that it yields the published norm tables: The T scores from the
   unweighted cumulative frequency distribution per gender and age group match
   all 486 values in `daten/normen/ipo16.json`,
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
| `--ungewichtet` | computes without the survey weight (variable `gewicht`) |
| `--kumulativ` | percentile rank as P(X ≤ x), as in the published tables |
| `--schnell` | 100 bootstrap draws, for trying out |
| `--nur-pruefen` | steps 1 and 2 only |

A second argument names the output folder (default
`normierung/ipo16/ausgabe`).

### Output

| File | Content |
|---|---|
| `norm_tables.csv` | per reference group and mean: percentile rank and T score with norm band, interval with fixed norm values (`T_cond_lo`, `T_cond_hi`), integrated interval (`T_int_lo`, `T_int_hi`), effective group size |
| `norm_tables_continuous.csv` | norms per gender and year of age |
| `compact/`, `json/` | compact tables and JSON norm file |
| `reliability.csv` | marginal reliability of the measurement model |
| `run_info.json` | versions and settings of the run |

### Adding the norms to the calculator

At the end, the script prints the call of `werkzeuge/normpipe_uebernehmen.py`
that enters a set of norms in `daten/normen/ipo16.json` from `norm_tables.csv`
and `run_info.json` (see
[docs/norm-files.md](../docs/norm-files.md#importing-norms-from-normpipe)). For
the norms in the calculator, first copy `norm_tables.csv`, `reliability.csv`,
and `run_info.json` to `normierung/ipo16/ergebnis/` and call the tool with
these files; `node tests/normen.mjs` then checks that calculator and table
agree. If a new run differs in sample or settings, also adapt the texts on the
IPO-16 (`rechner/ipo16.qmd`, `instrumente/ipo.qmd`, the overview in
`normwerte.qmd`, each with its English sister).

## Another instrument

Create a folder, write the configuration following
`vignette("instrument-config", package = "normpipe")`, and use the IPO-16 script
as a template: Adapt the columns of the data set, the rule for the sample, the
reference groups, and, where published tables exist, the comparison with them.
