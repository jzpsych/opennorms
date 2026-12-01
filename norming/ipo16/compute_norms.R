#!/usr/bin/env Rscript
# IPO-16: norms with normpipe from the raw data of the norm sample
#
# Run from the main folder of the repository:
#
#   Rscript norming/ipo16/compute_norms.R [raw data] [output folder] [options]
#
#   [raw data]       data set of the population survey as an SPSS file (.sav) or
#                    CSV file. Default: norming/ipo16/data/R21_BENECKE.SAV.
#                    The file contains individual data and does not belong in
#                    the repository.
#   [output folder]  default: norming/ipo16/output
#
# Options:
#   --unweighted     compute without the survey weight. The default is the
#                    weighted sample.
#   --cumulative     percentile rank as P(X <= x) as in the published norms
#                    instead of the midpoint percentile rank (normpipe default)
#   --quick          100 instead of 1,000 bootstrap draws, for trying out
#   --check-only     only build the sample and compare it with the publication
#
# Data: representative survey of the German-speaking resident population aged
# 14 and older (USUMA GmbH on behalf of Leipzig University, project 130101).
# 2,508 interviews from 20 April to 19 June 2013; multistage random sample in
# the ADM sampling system F2F (258 areas, random route, target person by Kish
# grid); response rate 57.5%. The questionnaires were filled in by the
# respondents themselves after the personal interview.
#
# Weight (variable gewicht, mean 1): adjustment of household sizes to the
# Mikrozensus, design weight proportional to the number of persons aged 14 and
# older in the household, then iterative adjustment to the distribution of
# age x gender (14 cells) and federal state in the Mikrozensus.
#
# The script
#   1. builds the norm sample as in Zimmermann et al. (2015): persons with at
#      most two missing responses on the IPO-16 (N = 2,502),
#   2. checks that this sample reproduces the published norm tables (T scores
#      from the unweighted cumulative frequency distribution per gender and age
#      group, compared with data/norms/ipo16.json),
#   3. computes norm values with normpipe and the configuration ipo16.yml per
#      gender and age group, for the total sample, and per year of age, each
#      with norm band, interval for fixed norm values, and integrated interval,
#   4. writes the tables to the output folder and prints the call with which
#      tools/import_normpipe.py turns them into a set of norms for the norm
#      calculator.
#
# Requires R (>= 4.2), normpipe (>= 1.0.0), and for SPSS files haven:
#   remotes::install_github("jzpsych/normpipe")
# With the package mirt, normpipe calibrates the measurement model with it;
# without mirt it uses its built-in estimator. The check in step 2 needs
# jsonlite.

args <- commandArgs(trailingOnly = TRUE)
options_given <- args[startsWith(args, "--")]
paths <- args[!startsWith(args, "--")]
known <- c("--unweighted", "--cumulative", "--quick", "--check-only")
if (length(setdiff(options_given, known)) > 0)
  stop("Unknown option: ", paste(setdiff(options_given, known), collapse = ", "))

# folder of this script (for ipo16.yml) and main folder of the repository
script <- sub("^--file=", "", grep("^--file=", commandArgs(FALSE), value = TRUE))
folder <- if (length(script) == 1) dirname(normalizePath(script)) else file.path("norming", "ipo16")
repo_root <- normalizePath(file.path(folder, "..", ".."))

raw_data <- if (length(paths) >= 1) paths[1] else file.path(folder, "data", "R21_BENECKE.SAV")
if (!file.exists(raw_data))
  stop("Raw data not found: ", raw_data,
       "\nUsage: Rscript norming/ipo16/compute_norms.R [raw data] [output folder] [options]")
output <- if (length(paths) >= 2) paths[2] else file.path(folder, "output")
weighted <- !("--unweighted" %in% options_given)
cumulative <- "--cumulative" %in% options_given
quick <- "--quick" %in% options_given

say <- function(...) cat(sprintf(...), "\n", sep = "")
number <- function(x) format(x, big.mark = ",")

# ---------------------------------------------------------------------------
# 1. Norm sample
# ---------------------------------------------------------------------------
# Variables of the data set: lfd (serial number), gewicht (survey weight),
# s2 (gender: 1 = male, 2 = female), alter (in years),
# q81_01 to q81_16 (IPO-16, responses 1 to 5; -1 = no answer, -2 = filter).

if (grepl("\\.sav$", raw_data, ignore.case = TRUE)) {
  if (!requireNamespace("haven", quietly = TRUE)) stop("SPSS files require the package haven.")
  data <- as.data.frame(haven::zap_labels(haven::read_sav(raw_data, user_na = TRUE)))
} else {
  data <- read.csv(raw_data, fileEncoding = "UTF-8-BOM")
}
names(data) <- tolower(names(data))
item_columns <- sprintf("q81_%02d", 1:16)
required <- c("lfd", "gewicht", "s2", "alter", item_columns)
if (length(setdiff(required, names(data))) > 0)
  stop("Columns missing in the data set: ", paste(setdiff(required, names(data)), collapse = ", "))

items <- data[, item_columns]
items[] <- lapply(items, as.numeric)
items[!is.na(items) & (items == -1 | items == -2)] <- NA
unexpected <- setdiff(unique(unlist(items)), c(1:5, NA))
if (length(unexpected) > 0)
  stop("Unexpected response values in the IPO-16: ", paste(unexpected, collapse = ", "))

max_missing <- 2
missing <- rowSums(is.na(items))
included <- missing <= max_missing
data <- data[included, ]
items <- items[included, ]
names(items) <- paste0("ipo", 1:16)

mean_score <- rowMeans(items, na.rm = TRUE)
gender <- ifelse(data$s2 == 1, "m", ifelse(data$s2 == 2, "f", NA))
age_breaks <- c(14, 21, 31, 41, 66, 76, Inf)
age_labels <- c("under21", "21_30", "31_40", "41_65", "66_75", "over75")
age_group <- cut(data$alter, age_breaks, labels = age_labels, right = FALSE)

say("Norm sample: N = %s (%s women, %s men), age %d to %d years",
    number(nrow(data)), number(sum(gender == "f")), number(sum(gender == "m")),
    min(data$alter), max(data$alter))
say("IPO-16 mean score: M = %.2f, SD = %.2f; %d persons with one or two missing responses",
    mean(mean_score), sd(mean_score), sum(missing[included] > 0))
say("Excluded: %d persons with more than %d missing responses", sum(!included), max_missing)

# The figures of the publication; a deviation means that the data set is a
# different one from that of the norming.
stopifnot(
  "The sample does not have N = 2,502" = nrow(data) == 2502,
  "The sample does not have 1,330 women and 1,172 men" =
    sum(gender == "f") == 1330 && sum(gender == "m") == 1172,
  "Age outside the age groups" = !anyNA(age_group),
  "Serial numbers are not unique" = !anyDuplicated(data$lfd),
  "Weights are missing or not positive" = !anyNA(data$gewicht) && all(data$gewicht > 0)
)

weight <- as.numeric(data$gewicht)
say("Survey weight: %.2f to %.2f, mean %.2f; Kish effective sample size %s",
    min(weight), max(weight), mean(weight), number(round(sum(weight)^2 / sum(weight^2))))
say("IPO-16 mean score weighted: M = %.2f", weighted.mean(mean_score, weight))

# ---------------------------------------------------------------------------
# 2. Comparison with the published norm tables
# ---------------------------------------------------------------------------
# Zimmermann et al. (2015), appendix: T scores from the relative cumulative
# frequency of the mean score per gender and age group, unweighted, rounded to
# whole T scores.

check_published <- function() {
  file <- file.path(repo_root, "data", "norms", "ipo16.json")
  if (!file.exists(file) || !requireNamespace("jsonlite", quietly = TRUE)) {
    say("Comparison with the publication skipped (data/norms/ipo16.json or jsonlite missing).")
    return(invisible(NA))
  }
  sources <- jsonlite::fromJSON(file, simplifyVector = FALSE)$sources
  source <- Filter(function(s) s$id == "zimmermann2015", sources)[[1]]
  columns <- unlist(source$columns)
  compared <- 0; deviating <- 0
  for (row in source$rows) {
    # the table gives the mean score with two decimals; possible are sixteenths
    x <- round(row[[1]] * 16) / 16
    for (j in seq_along(columns)) {
      t_published <- row[[j + 1]]
      if (is.null(t_published)) next
      parts <- strsplit(columns[j], "_", fixed = TRUE)[[1]]
      g <- parts[1]
      a <- paste(parts[-1], collapse = "_")
      values <- mean_score[gender == g & age_group == a]
      t_new <- round(50 + 10 * qnorm(mean(values <= x + 1e-9)))
      compared <- compared + 1
      if (!isTRUE(t_new == t_published)) deviating <- deviating + 1
    }
  }
  say("Comparison with Zimmermann et al. (2015): %d of %d published T scores reproduced",
      compared - deviating, compared)
  if (deviating > 0) stop("The published norm tables are not reproduced.")
  invisible(TRUE)
}
check_published()

if ("--check-only" %in% options_given) quit(save = "no")

# ---------------------------------------------------------------------------
# 3. Norms with normpipe
# ---------------------------------------------------------------------------

if (!requireNamespace("normpipe", quietly = TRUE))
  stop('normpipe is missing: remotes::install_github("jzpsych/normpipe")')
library(normpipe)
if (!requireNamespace("mirt", quietly = TRUE))
  say("Note: mirt is not installed; normpipe uses its built-in estimator.")

inst <- read_instrument(file.path(folder, "ipo16.yml"))
if (cumulative) inst$uncertainty$pctl_convention <- "cumulative"
if (quick) inst$uncertainty$n_boot <- 100

meta <- data.frame(id = as.integer(data$lfd), gender = gender, age = as.numeric(data$alter))
if (weighted) meta$weight <- weight

# The mean score that normpipe computes must be the one of the publication
stopifnot(isTRUE(all.equal(score_scales(items, inst)$ipo16_gesamt, unname(mean_score))))

say("normpipe %s: %s, %s, %d bootstrap draws",
    as.character(packageVersion("normpipe")),
    if (weighted) "weighted" else "unweighted",
    if (cumulative) "cumulative percentile rank" else "midpoint percentile rank",
    inst$uncertainty$n_boot)

# reference of the set of norms: the norm sample and normpipe
citation <- paste0(
  "Zimmermann, J., Benecke, C., Hörz-Sagstetter, S., & Dammann, G. (2015). ",
  "Normierung der deutschsprachigen 16-Item-Version des Inventars der Persönlichkeitsorganisation (IPO-16). ",
  "Zeitschrift für Psychosomatische Medizin und Psychotherapie, 61(1), 5–18. ",
  "https://doi.org/10.13109/zptm.2015.61.1.5 ",
  "Zimmermann, J. (2026). normpipe: Population-referenced norms with two layers of uncertainty for any questionnaire ",
  "(R package version ", as.character(packageVersion("normpipe")), "). https://github.com/jzpsych/normpipe")

run_norming(inst, ref = list(meta = meta, items = items), out_dir = output,
            stages = c("calibrate", "norms", "continuous_norms", "intervals", "export"),
            citation = citation)

# ---------------------------------------------------------------------------
# 4. Result
# ---------------------------------------------------------------------------

table <- read.csv(file.path(output, "norm_tables.csv"))
rel <- read.csv(file.path(output, "reliability.csv"))
say("\nOutput in %s:", output)
say("  norm_tables.csv             %s rows: %d reference groups x %d mean scores",
    number(nrow(table)), length(unique(table$cell)), length(unique(table$raw)))
say("  norm_tables_continuous.csv  norms per year of age, per gender")
say("  compact/, json/             compact tables and JSON norm file")
say("  reliability.csv             marginal reliability of the measurement model")
say("  run_info.json               versions and settings of the run")
print(rel, row.names = FALSE)

overall <- table[table$cell == "overall", ]
selection <- overall[overall$raw %in% c(1, 1.5, 2, 2.5, 3, 3.5, 4), ]
columns <- intersect(c("raw", "pctl_med", "T", "T_lo", "T_hi", "T_cond_lo", "T_cond_hi", "T_int_lo", "T_int_hi"),
                     names(selection))
selection$pctl_med <- 100 * selection$pctl_med
say("\nTotal norms, selection: percentile rank, T score with norm band (T_lo, T_hi), interval for fixed")
say("norm values (T_cond), and integrated interval (T_int):")
print(round(selection[, columns], 1), row.names = FALSE)

# texts of the set of norms, in German and English
sample_type <- if (weighted) c("gewichtet nach Haushaltsgröße, Alter, Geschlecht und Bundesland",
                               "weighted by household size, age, gender, and federal state") else
  c("ungewichtet", "unweighted")
how <- if (weighted) c("mit Umfragegewicht, ", "with the survey weight, ") else c("", "")
rank <- if (cumulative) c("kumulativer Prozentrang", "cumulative percentile rank") else
  c("Prozentrangmitte statt kumulativem Prozentrang", "midpoint instead of cumulative percentile rank")
note <- c(
  paste0("Dieselbe Stichprobe wie die publizierten Normen, neu ausgewertet: ", how[1], rank[1],
         ", alle möglichen Mittelwerte von 1,00 bis 5,00 und zusätzlich die Gesamtstichprobe als Bezugsgruppe. ",
         "Die T-Werte weichen deshalb von den publizierten Tabellen ab."),
  paste0("The same sample as the published norms, reanalyzed: ", how[2], rank[2],
         ", all possible mean scores from 1.00 to 5.00, and the total sample as an additional reference group. ",
         "The T scores therefore differ from the published tables."))
cat("\nTo use as a set of norms in the norm calculator (adapt the texts if needed):\n\n",
    "python3 tools/import_normpipe.py ", file.path(output, "norm_tables.csv"), " ",
    file.path(output, "run_info.json"), " \\\n",
    "    --instrument data/norms/ipo16.json --version ipo16 --scale gesamt --id normpipe \\\n",
    "    --short \"Daten: Zimmermann et al. (2015)\" --short-en \"Data: Zimmermann et al. (2015)\" \\\n",
    "    --citation \"", citation, "\" \\\n",
    "    --sample \"bevölkerungsrepräsentative Umfrage von 2013, N = 2.502 (1.330 Frauen, 1.172 Männer), ", sample_type[1], "\" \\\n",
    "    --sample-en \"Population-representative survey from 2013, N = 2,502 (1,330 women, 1,172 men), ", sample_type[2], "\" \\\n",
    "    --note \"", note[1], "\" \\\n",
    "    --note-en \"", note[2], "\" \\\n",
    "    --insert\n", sep = "")
