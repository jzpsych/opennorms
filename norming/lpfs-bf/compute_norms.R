#!/usr/bin/env Rscript
# LPFS-BF 2.0: norms with normpipe from the raw data of the norm sample
#
# Run from the main folder of the repository:
#
#   Rscript norming/lpfs-bf/compute_norms.R [raw data] [output folder] [options]
#
#   [raw data]       data set of the population survey as an SPSS file (.sav) or
#                    CSV file. Default:
#                    norming/lpfs-bf/data/REP_29_LPFS_BSI_ACE.sav. The file
#                    contains individual data and does not belong in the
#                    repository.
#   [output folder]  default: norming/lpfs-bf/output
#
# Options:
#   --unweighted     compute without the survey weight. The default is the
#                    weighted sample.
#   --cumulative     percentile rank as P(X <= x) as in the published norms
#                    instead of the midpoint percentile rank (normpipe default)
#   --quick          100 instead of 1,000 bootstrap draws, for trying out
#   --check-only     only build the sample and compare it with the publication
#
# Data: population survey in Germany, persons aged 14 and older, interviews
# from 10 February to 25 April 2020 (see data-source.md). The survey weight
# (variable gewicht, mean 1) has no documentation at hand; it is assumed to be
# built like the weight of the IPO-16 survey by the same survey institute. This
# assumption is provisional.
#
# The script
#   1. builds the norm sample of Spitzer et al. (2021): persons with complete
#      responses on the LPFS-BF 2.0 and a known age (N = 2,470),
#   2. checks that this sample reproduces the published norm tables (T scores
#      from the unweighted cumulative frequency distribution, total, per
#      gender, and per gender and age group, compared with
#      data/norms/lpfs-bf.json),
#   3. computes norm values with normpipe and the configuration lpfs-bf.yml per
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

# folder of this script (for lpfs-bf.yml) and main folder of the repository
script <- sub("^--file=", "", grep("^--file=", commandArgs(FALSE), value = TRUE))
folder <- if (length(script) == 1) dirname(normalizePath(script)) else file.path("norming", "lpfs-bf")
repo_root <- normalizePath(file.path(folder, "..", ".."))

raw_data <- if (length(paths) >= 1) paths[1] else file.path(folder, "data", "REP_29_LPFS_BSI_ACE.sav")
if (!file.exists(raw_data))
  stop("Raw data not found: ", raw_data,
       "\nUsage: Rscript norming/lpfs-bf/compute_norms.R [raw data] [output folder] [options]")
output <- if (length(paths) >= 2) paths[2] else file.path(folder, "output")
weighted <- !("--unweighted" %in% options_given)
cumulative <- "--cumulative" %in% options_given
quick <- "--quick" %in% options_given

say <- function(...) cat(sprintf(...), "\n", sep = "")
number <- function(x) format(x, big.mark = ",")

# ---------------------------------------------------------------------------
# 1. Norm sample
# ---------------------------------------------------------------------------
# Variables of the data set: ID (case number), gewicht (survey weight),
# s2 (gender: 1 = male, 2 = female), Age (completed years on the day of the
# interview), s3_2 (year of birth; -1 = no answer), q10_1 to q10_12 (LPFS-BF
# 2.0, responses 1 to 4).

if (grepl("\\.sav$", raw_data, ignore.case = TRUE)) {
  if (!requireNamespace("haven", quietly = TRUE)) stop("SPSS files require the package haven.")
  data <- as.data.frame(haven::zap_labels(haven::read_sav(raw_data, user_na = TRUE)))
} else {
  data <- read.csv(raw_data, fileEncoding = "UTF-8-BOM")
}
names(data) <- tolower(names(data))
item_columns <- sprintf("q10_%d", 1:12)
required <- c("id", "gewicht", "s2", "age", "s3_2", item_columns)
if (length(setdiff(required, names(data))) > 0)
  stop("Columns missing in the data set: ", paste(setdiff(required, names(data)), collapse = ", "))

items <- data[, item_columns]
items[] <- lapply(items, as.numeric)
items[!is.na(items) & items < 0] <- NA
unexpected <- setdiff(unique(unlist(items)), c(1:4, NA))
if (length(unexpected) > 0)
  stop("Unexpected response values in the LPFS-BF: ", paste(unexpected, collapse = ", "))

complete <- rowSums(is.na(items)) == 0
known_age <- !is.na(data$age)
included <- complete & known_age
say("Data set: %s cases; %s with complete LPFS-BF responses, of them %s with a known age",
    number(nrow(data)), number(sum(complete)), number(sum(included)))

data <- data[included, ]
items <- items[included, ]
names(items) <- paste0("lpfs", 1:12)
sum_score <- rowSums(items)
gender <- ifelse(data$s2 == 1, "m", ifelse(data$s2 == 2, "f", NA))

say("Norm sample of the publication: N = %s (%s women, %s men)",
    number(nrow(data)), number(sum(gender == "f")), number(sum(gender == "m")))
say("LPFS-BF total score: M = %.2f, SD = %.2f", mean(sum_score), sd(sum_score))

# The figures of the publication; a deviation means that the data set is a
# different one from that of the norming.
stopifnot(
  "The sample does not have N = 2,470" = nrow(data) == 2470,
  "The sample does not have 1,237 women and 1,233 men" =
    sum(gender == "f") == 1237 && sum(gender == "m") == 1233
)

# ---------------------------------------------------------------------------
# 2. Comparison with the published norm tables
# ---------------------------------------------------------------------------
# Spitzer et al. (2021), Table 5: T scores from the relative cumulative
# frequency of the total score, unweighted, rounded to whole T scores. The age
# groups follow the age reached in 2020 (2020 minus year of birth), not the
# age on the day of the interview; for one person without a year of birth the
# age on the day of the interview counts.

check_published <- function() {
  file <- file.path(repo_root, "data", "norms", "lpfs-bf.json")
  if (!file.exists(file) || !requireNamespace("jsonlite", quietly = TRUE)) {
    say("Comparison with the publication skipped (data/norms/lpfs-bf.json or jsonlite missing).")
    return(invisible(NA))
  }
  birth_year <- as.numeric(data$s3_2)
  age_2020 <- ifelse(!is.na(birth_year) & birth_year > 1900, 2020 - birth_year, data$age)
  sources <- jsonlite::fromJSON(file, simplifyVector = FALSE)$sources
  source <- Filter(function(s) s$id == "spitzer2021", sources)[[1]]
  groups <- setNames(source$groups, vapply(source$groups, function(g) g$id, ""))
  members <- function(g) {
    m <- rep(TRUE, nrow(data))
    if (!is.null(g$gender)) m <- m & gender == g$gender
    if (!is.null(g$age)) {
      if (!is.null(g$age[[1]])) m <- m & age_2020 >= g$age[[1]]
      if (!is.null(g$age[[2]])) m <- m & age_2020 <= g$age[[2]]
    }
    m
  }
  columns <- unlist(source$columns)
  compared <- 0; deviating <- 0; sizes <- 0
  for (j in seq_along(columns)) {
    g <- groups[[columns[j]]]
    values <- sum_score[members(g)]
    if (length(values) != g$n) sizes <- sizes + 1
    for (row in source$rows) {
      t_published <- row[[j + 1]]
      if (is.null(t_published)) next
      t_new <- round(50 + 10 * qnorm(mean(values <= row[[1]])))
      compared <- compared + 1
      if (!isTRUE(t_new == t_published)) deviating <- deviating + 1
    }
  }
  say("Comparison with Spitzer et al. (2021): %d of %d group sizes and %d of %d published T scores reproduced",
      length(columns) - sizes, length(columns), compared - deviating, compared)
  if (deviating > 0 || sizes > 0) stop("The published norm tables are not reproduced.")
  invisible(TRUE)
}
check_published()

if ("--check-only" %in% options_given) quit(save = "no")

# ---------------------------------------------------------------------------
# 3. Norms with normpipe
# ---------------------------------------------------------------------------
# The normpipe norms use the age on the day of the interview and leave out the
# one person without a survey weight (case number 9, which occurs twice in the
# data set), so that every case number is unique.

has_weight <- !is.na(data$gewicht) & data$gewicht > 0
say("\nnormpipe sample: %s persons (%d without a survey weight left out)",
    number(sum(has_weight)), sum(!has_weight))
data <- data[has_weight, ]
items <- items[has_weight, ]
sum_score <- sum_score[has_weight]
gender <- gender[has_weight]
stopifnot(
  "Case numbers are not unique" = !anyDuplicated(data$id),
  "Age outside the age groups" = all(data$age >= 14)
)

weight <- as.numeric(data$gewicht)
say("Survey weight: %.2f to %.2f, mean %.2f; Kish effective sample size %s",
    min(weight), max(weight), mean(weight), number(round(sum(weight)^2 / sum(weight^2))))
say("LPFS-BF total score weighted: M = %.2f", weighted.mean(sum_score, weight))

if (!requireNamespace("normpipe", quietly = TRUE))
  stop('normpipe is missing: remotes::install_github("jzpsych/normpipe")')
library(normpipe)
if (!requireNamespace("mirt", quietly = TRUE))
  say("Note: mirt is not installed; normpipe uses its built-in estimator.")

inst <- read_instrument(file.path(folder, "lpfs-bf.yml"))
if (cumulative) inst$uncertainty$pctl_convention <- "cumulative"
if (quick) inst$uncertainty$n_boot <- 100

meta <- data.frame(id = as.integer(data$id), gender = gender, age = as.numeric(data$age))
if (weighted) meta$weight <- weight

# The total score that normpipe computes must be the one of the publication
stopifnot(isTRUE(all.equal(score_scales(items, inst)$lpfsbf_total, unname(sum_score))))

say("normpipe %s: %s, %s, %d bootstrap draws",
    as.character(packageVersion("normpipe")),
    if (weighted) "weighted" else "unweighted",
    if (cumulative) "cumulative percentile rank" else "midpoint percentile rank",
    inst$uncertainty$n_boot)

# reference of the set of norms: the norm sample and normpipe
citation <- paste0(
  "Spitzer, C., Müller, S., Kerber, A., Hutsebaut, J., Brähler, E., & Zimmermann, J. (2021). ",
  "Die deutsche Version der Level of Personality Functioning Scale-Brief Form 2.0 (LPFS-BF): ",
  "Faktorenstruktur, konvergente Validität und Normwerte in der Allgemeinbevölkerung. ",
  "Psychotherapie, Psychosomatik, Medizinische Psychologie, 71(7), 284–293. ",
  "https://doi.org/10.1055/a-1343-2396 ",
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
say("  norm_tables.csv             %s rows: %d reference groups x %d total scores",
    number(nrow(table)), length(unique(table$cell)), length(unique(table$raw)))
say("  norm_tables_continuous.csv  norms per year of age, per gender")
say("  compact/, json/             compact tables and JSON norm file")
say("  reliability.csv             marginal reliability of the measurement model")
say("  run_info.json               versions and settings of the run")
print(rel, row.names = FALSE)

overall <- table[table$cell == "overall", ]
selection <- overall[overall$raw %in% c(12, 15, 18, 21, 24, 30, 36, 42, 48), ]
columns <- intersect(c("raw", "pctl_med", "T", "T_lo", "T_hi", "T_cond_lo", "T_cond_hi", "T_int_lo", "T_int_hi"),
                     names(selection))
selection$pctl_med <- 100 * selection$pctl_med
say("\nTotal norms, selection: percentile rank, T score with norm band (T_lo, T_hi), interval for fixed")
say("norm values (T_cond), and integrated interval (T_int):")
print(round(selection[, columns], 1), row.names = FALSE)

# texts of the set of norms, in German and English
n_women <- sum(gender == "f"); n_men <- sum(gender == "m")
german_number <- function(x) format(x, big.mark = ".", decimal.mark = ",")
sample_type <- if (weighted) c("mit Umfragegewicht", "with the survey weight") else c("ungewichtet", "unweighted")
how <- if (weighted) c("mit Umfragegewicht, ", "with the survey weight, ") else c("", "")
rank <- if (cumulative) c("kumulativer Prozentrang", "cumulative percentile rank") else
  c("Prozentrangmitte statt kumulativem Prozentrang", "midpoint instead of cumulative percentile rank")
note <- c(
  paste0("Dieselbe Stichprobe wie die publizierten Normen ohne eine Person ohne Umfragegewicht, neu ausgewertet: ",
         how[1], rank[1], ", Altersgruppen nach dem Alter am Tag der Befragung und alle möglichen Gesamtwerte ",
         "von 12 bis 48. Bezugsgruppen sind die Gesamtstichprobe sowie Geschlecht und Altersgruppe; Normen nur ",
         "nach Geschlecht gibt es hier nicht. Die T-Werte weichen deshalb von den publizierten Tabellen ab."),
  paste0("The same sample as the published norms without one person who has no survey weight, reanalyzed: ",
         how[2], rank[2], ", age groups by age on the day of the interview, and all possible total scores ",
         "from 12 to 48. Reference groups are the total sample and gender and age group; there are no norms ",
         "by gender alone. The T scores therefore differ from the published tables."))
cat("\nTo use as a set of norms in the norm calculator (adapt the texts if needed):\n\n",
    "python3 tools/import_normpipe.py ", file.path(output, "norm_tables.csv"), " ",
    file.path(output, "run_info.json"), " \\\n",
    "    --instrument data/norms/lpfs-bf.json --version lpfsbf --scale total --id normpipe \\\n",
    "    --short \"Daten: Spitzer et al. (2021)\" --short-en \"Data: Spitzer et al. (2021)\" \\\n",
    "    --citation \"", citation, "\" \\\n",
    "    --sample \"bevölkerungsrepräsentative Umfrage von 2020, N = ", german_number(nrow(data)), " (",
    german_number(n_women), " Frauen, ", german_number(n_men), " Männer), ", sample_type[1], "\" \\\n",
    "    --sample-en \"Population-representative survey from 2020, N = ", number(nrow(data)), " (",
    number(n_women), " women, ", number(n_men), " men), ", sample_type[2], "\" \\\n",
    "    --note \"", note[1], "\" \\\n",
    "    --note-en \"", note[2], "\" \\\n",
    "    --insert\n", sep = "")
