#!/usr/bin/env Rscript
# CAMSQ: norms with normpipe from an online panel survey
#
# Run from the main folder of the repository:
#
#   Rscript norming/camsq/compute_norms.R [raw data] [output folder] [options]
#
#   [raw data]       CSV extract of the survey with the CAMSQ items and the
#                    panel's sociodemographic data. Default:
#                    norming/camsq/data/JACUL_CAMSQ_Demografie_N1010.csv. The
#                    file contains individual data and does not belong in the
#                    repository.
#   [output folder]  default: norming/camsq/output
#
# Options:
#   --unweighted          no weighting
#   --no-education        weight by age group and gender only
#   --no-straightliners   leave out the persons with the same response on all
#                         20 items
#   --cumulative          percentile rank as P(X <= x) instead of the midpoint
#                         percentile rank (normpipe default)
#   --quick               100 instead of 1,000 bootstrap draws, for trying out
#   --check-only          only build the sample and the weights
#
# Data: online survey of an access panel, quota sample by age, gender, and
# school-leaving qualification, persons aged 18 and older, fieldwork from 8 to
# 21 April 2022 (see data-source.md). The data set has no weights. The script
# rakes the sample to two population margins from the Federal Statistical
# Office (files in population/):
#   - age group x gender: population on 31 December 2021 (GENESIS table
#     12411-0006), single years of age 18 to 70,
#   - age group x school-leaving qualification: shares in the Mikrozensus 2022
#     (GENESIS table 12211-0100, age groups 15-24, 25-34, ..., 65-74) applied
#     to the population of each age group.
#
# The script
#   1. checks the data set against the figures of its documentation,
#   2. builds the norm sample (persons aged 18 to 70: N = 1,008),
#   3. builds the population margins and rakes the sample to them,
#   4. computes norm values with normpipe and the configuration camsq.yml per
#      age group, for the total sample, and per year of age, each with norm
#      band, interval for fixed norm values, and integrated interval,
#   5. writes the tables to the output folder and prints the call with which
#      tools/import_normpipe.py turns them into a set of norms for the norm
#      calculator (both scales in one norm file).
#
# Requires R (>= 4.2) and normpipe (>= 1.0.0) with the package survey:
#   remotes::install_github("jzpsych/normpipe")
# With the package mirt, normpipe calibrates the measurement model with it;
# without mirt it uses its built-in estimator.

args <- commandArgs(trailingOnly = TRUE)
options_given <- args[startsWith(args, "--")]
paths <- args[!startsWith(args, "--")]
known <- c("--unweighted", "--no-education", "--no-straightliners", "--cumulative", "--quick",
           "--check-only")
if (length(setdiff(options_given, known)) > 0)
  stop("Unknown option: ", paste(setdiff(options_given, known), collapse = ", "))

# folder of this script (for camsq.yml and population/) and main folder of the
# repository
script <- sub("^--file=", "", grep("^--file=", commandArgs(FALSE), value = TRUE))
folder <- if (length(script) == 1) dirname(normalizePath(script)) else file.path("norming", "camsq")

raw_data <- if (length(paths) >= 1) paths[1] else file.path(folder, "data", "JACUL_CAMSQ_Demografie_N1010.csv")
if (!file.exists(raw_data))
  stop("Raw data not found: ", raw_data,
       "\nUsage: Rscript norming/camsq/compute_norms.R [raw data] [output folder] [options]")
output <- if (length(paths) >= 2) paths[2] else file.path(folder, "output")
weighted <- !("--unweighted" %in% options_given)
by_education <- !("--no-education" %in% options_given)
drop_straightliners <- "--no-straightliners" %in% options_given
cumulative <- "--cumulative" %in% options_given
quick <- "--quick" %in% options_given

say <- function(...) cat(sprintf(...), "\n", sep = "")
number <- function(x) format(x, big.mark = ",")
alpha <- function(x) {
  k <- ncol(x)
  k / (k - 1) * (1 - sum(apply(x, 2, var)) / var(rowSums(x)))
}

# ---------------------------------------------------------------------------
# 1. Data set
# ---------------------------------------------------------------------------
# Variables: CASE (case number), age (years, from the panel's screening data),
# gender (1 = female, 2 = male), education (school-leaving qualification:
# 1 = none or still at school, 2 = Volks-/Hauptschule, 3 = Mittel-, Real-,
# Handelsschule, 4 = Abitur or Fachhochschulreife), CQ01_01 to CQ01_20 (CAMSQ
# items 1 to 20 in the order of the original publication, responses 1 to 7).

data <- read.csv(raw_data, fileEncoding = "UTF-8-BOM")
item_columns <- sprintf("CQ01_%02d", 1:20)
required <- c("CASE", "age", "gender", "education", item_columns)
if (length(setdiff(required, names(data))) > 0)
  stop("Columns missing in the data set: ", paste(setdiff(required, names(data)), collapse = ", "))

items <- data[, item_columns]
items[] <- lapply(items, as.numeric)
unexpected <- setdiff(unique(unlist(items)), 1:7)
if (length(unexpected) > 0)
  stop("Unexpected response values in the CAMSQ: ", paste(unexpected, collapse = ", "))
names(items) <- paste0("cq", 1:20)

self_items <- c(1, 4, 5, 7, 9, 11, 13, 14, 16, 20)
other_items <- setdiff(1:20, self_items)
self <- rowMeans(items[, self_items])
other <- rowMeans(items[, other_items])

say("Data set: %s persons, %s with a known age", number(nrow(data)), number(sum(!is.na(data$age))))
say("Self-Certainty: M = %.2f, SD = %.2f, alpha = %.2f", mean(self), sd(self), alpha(items[, self_items]))
say("Other-Certainty: M = %.2f, SD = %.2f, alpha = %.2f", mean(other), sd(other), alpha(items[, other_items]))

# The figures of the documentation of the data set; a deviation means that the
# data set is a different one.
stopifnot(
  "The data set does not have N = 1,010" = nrow(data) == 1010,
  "Case numbers are not unique" = !anyDuplicated(data$CASE),
  "Gender counts differ from 521 women and 489 men" =
    sum(data$gender == 1) == 521 && sum(data$gender == 2) == 489,
  "Education counts differ from 3, 164, 563, 280" =
    identical(as.vector(table(factor(data$education, 1:4))), c(3L, 164L, 563L, 280L)),
  "Self-Certainty differs from M = 5.25, SD = 0.92" = round(mean(self), 2) == 5.25 && round(sd(self), 2) == 0.92,
  "Other-Certainty differs from M = 4.63, SD = 0.97" = round(mean(other), 2) == 4.63 && round(sd(other), 2) == 0.97,
  "Correlation of the scales differs from .55" = round(cor(self, other), 2) == 0.55
)

# ---------------------------------------------------------------------------
# 2. Norm sample
# ---------------------------------------------------------------------------
# The panel sample covers ages 18 to 70; one person aged 75 lies outside this
# range and one person has no valid age. Both are left out, so that every
# person of the norm sample can be weighted.

same_response <- apply(items, 1, function(x) length(unique(x)) == 1)
included <- !is.na(data$age) & data$age >= 18 & data$age <= 70
say("\nNorm sample: %s persons aged 18 to 70 (%d without a valid age, %d older than 70 left out)",
    number(sum(included)), sum(is.na(data$age)), sum(!is.na(data$age) & data$age > 70))
say("Persons with the same response on all 20 items: %d", sum(same_response[included]))
# Differences between women and men (standardized mean difference, women minus
# men): they are small on both scales, so the norms have no reference groups by
# gender.
cohen_d <- function(x, female) {
  a <- x[female]; b <- x[!female]
  (mean(a) - mean(b)) / sqrt(((length(a) - 1) * var(a) + (length(b) - 1) * var(b)) / (length(a) + length(b) - 2))
}
female <- data$gender[included] == 1
say("Women minus men (d): Self-Certainty %.2f, Other-Certainty %.2f",
    cohen_d(self[included], female), cohen_d(other[included], female))
if (drop_straightliners) {
  included <- included & !same_response
  say("  left out (--no-straightliners): N = %s", number(sum(included)))
}
data <- data[included, ]
items <- items[included, ]

meta <- data.frame(
  id = as.integer(data$CASE),
  gender = ifelse(data$gender == 1, "f", "m"),
  age = as.numeric(data$age),
  # school-leaving qualification in three groups; "none" (3 persons) is merged
  # with Volks-/Hauptschule
  education = c("low", "low", "mid", "high")[data$education],
  weight = 1
)

# ---------------------------------------------------------------------------
# 3. Population margins and weights
# ---------------------------------------------------------------------------

if (!requireNamespace("normpipe", quietly = TRUE))
  stop('normpipe is missing: remotes::install_github("jzpsych/normpipe")')
library(normpipe)
if (!requireNamespace("mirt", quietly = TRUE))
  say("Note: mirt is not installed; normpipe uses its built-in estimator.")

inst <- read_instrument(file.path(folder, "camsq.yml"))
if (cumulative) inst$uncertainty$pctl_convention <- "cumulative"
if (quick) inst$uncertainty$n_boot <- 100

# Population on 31 December 2021 by single year of age and gender
population <- read.csv(file.path(folder, "population", "bevoelkerung_12411-0006.csv"),
                       colClasses = "character")
population <- population[population$stichtag == "2021-12-31" & grepl("^[0-9]+$", population$alter), ]
population$age <- as.integer(population$alter)
population <- population[population$age >= 18 & population$age <= 70, ]
population <- rbind(
  data.frame(age = population$age, gender = "m", Freq = as.numeric(population$maennlich)),
  data.frame(age = population$age, gender = "f", Freq = as.numeric(population$weiblich)))
population <- add_groups(population, inst)
margin_age_gender <- aggregate(Freq ~ age_group + gender, data = population, FUN = sum)

# School-leaving qualification by age group in the Mikrozensus 2022 (persons in
# households at their main residence, in thousands). The shares among persons
# with a known qualification are applied to the population of each age group.
# Persons still at school and persons without information on the kind of
# qualification are left out of the shares; cells without a value ("/": too
# few cases; "x": not possible) count as zero.
mikrozensus <- read.csv(file.path(folder, "population", "schulabschluss_12211-0100.csv"),
                        colClasses = "character")
mikrozensus <- mikrozensus[mikrozensus$jahr == "2022" & mikrozensus$geschlecht == "insgesamt", ]
value <- function(x) {
  v <- suppressWarnings(as.numeric(gsub("[()]", "", x)))
  ifelse(is.na(v), 0, v)
}
qualification <- data.frame(
  mz_group = mikrozensus$altersgruppe,
  low = value(mikrozensus$haupt_volksschule) + value(mikrozensus$ohne_abschluss),
  mid = value(mikrozensus$realschule_gleichwertig) + value(mikrozensus$polytechnische_oberschule),
  high = value(mikrozensus$fh_hochschulreife))
groups_mz <- c("[18,25)" = "15-24", "[25,35)" = "25-34", "[35,45)" = "35-44", "[45,55)" = "45-54",
               "[55,65)" = "55-64", "[65,71)" = "65-74")
age_totals <- aggregate(Freq ~ age_group, data = margin_age_gender, FUN = sum)
margin_age_education <- do.call(rbind, lapply(seq_len(nrow(age_totals)), function(i) {
  g <- as.character(age_totals$age_group[i])
  q <- qualification[qualification$mz_group == groups_mz[[g]], c("low", "mid", "high")]
  share <- unlist(q) / sum(q)
  data.frame(age_group = g, education = names(share), Freq = age_totals$Freq[i] * share)
}))
margin_age_education$age_group <- factor(margin_age_education$age_group, levels = levels(margin_age_gender$age_group))
rownames(margin_age_education) <- NULL

margins <- if (by_education) list(margin_age_gender, margin_age_education) else list(margin_age_gender)

share_table <- function(w) {
  d <- add_groups(meta, inst)
  d$w <- w
  by_age_gender <- tapply(d$w, list(d$age_group, d$gender), sum) / sum(d$w)
  by_age_education <- tapply(d$w, list(d$age_group, d$education), sum)
  by_age_education <- by_age_education / rowSums(by_age_education)
  list(age_gender = round(100 * by_age_gender, 1),
       age_education = round(100 * by_age_education[, c("low", "mid", "high")], 1))
}
population_shares <- list(
  age_gender = round(100 * tapply(margin_age_gender$Freq, list(margin_age_gender$age_group, margin_age_gender$gender), sum) /
                       sum(margin_age_gender$Freq), 1),
  age_education = round(100 * tapply(margin_age_education$Freq, list(margin_age_education$age_group,
                                                                       margin_age_education$education), sum)[, c("low", "mid", "high")] /
                          as.vector(tapply(margin_age_education$Freq, margin_age_education$age_group, sum)), 1))

if (weighted) {
  raked <- rake_to_margins(meta, margins, inst, trim_quantile = inst$weighting$trim_quantile,
                           rerake = inst$weighting$rerake, incomplete = inst$weighting$incomplete)
  dg <- attr(raked, "diagnostics")
  raked <- raked[match(meta$id, raked$id), ]
  stopifnot("Not every person could be weighted" = !anyNA(raked$weight_raked))
  say("\nWeights (%s): %.2f to %.2f, Kish effective sample size %s of %s; %d rounds of raking and trimming",
      if (by_education) "age group x gender, age group x school-leaving qualification" else "age group x gender",
      min(raked$weight_raked), max(raked$weight_raked), number(round(dg$kish_neff_raked)),
      number(nrow(meta)), dg$rounds)
  shares <- list(unweighted = share_table(rep(1, nrow(meta))), weighted = share_table(raked$weight_raked),
                 population = population_shares)
  for (part in c("age_gender", "age_education")) {
    say("\nShares in percent, %s:", sub("_", " x ", part))
    tab <- cbind(shares$unweighted[[part]], shares$weighted[[part]], shares$population[[part]])
    colnames(tab) <- paste(rep(c("sample", "weighted", "population"), each = ncol(shares$unweighted[[part]])),
                           colnames(tab))
    print(tab)
  }
  say("\nSelf-Certainty weighted: M = %.2f; Other-Certainty weighted: M = %.2f",
      weighted.mean(self[included], raked$weight_raked), weighted.mean(other[included], raked$weight_raked))
}

if ("--check-only" %in% options_given) quit(save = "no")

# ---------------------------------------------------------------------------
# 4. Norms with normpipe
# ---------------------------------------------------------------------------

stopifnot(isTRUE(all.equal(score_scales(items, inst)$camsq_self, unname(self[included]))),
          isTRUE(all.equal(score_scales(items, inst)$camsq_other, unname(other[included]))))

say("\nnormpipe %s: %s, %s, %d bootstrap draws",
    as.character(packageVersion("normpipe")),
    if (!weighted) "unweighted" else if (by_education) "raked to age group x gender and age group x education" else
      "raked to age group x gender",
    if (cumulative) "cumulative percentile rank" else "midpoint percentile rank",
    inst$uncertainty$n_boot)

citation <- paste0(
  "Müller, S., Wendt, L. P., & Zimmermann, J. (2023). Development and validation of the Certainty About ",
  "Mental States Questionnaire (CAMSQ): A self-report measure of mentalizing oneself and others. ",
  "Assessment, 30(3), 651–674. https://doi.org/10.1177/10731911211061280 ",
  "Zimmermann, J. (2026). normpipe: Population-referenced norms with two layers of uncertainty for any questionnaire ",
  "(R package version ", as.character(packageVersion("normpipe")), "). https://github.com/jzpsych/normpipe")

run_norming(inst, ref = list(meta = meta, items = items), out_dir = output,
            margins = if (weighted) margins else NULL,
            stages = c("calibrate", "norms", "continuous_norms", "intervals", "export"),
            citation = citation)

# ---------------------------------------------------------------------------
# 5. Result
# ---------------------------------------------------------------------------

table <- read.csv(file.path(output, "norm_tables.csv"))
rel <- read.csv(file.path(output, "reliability.csv"))
say("\nOutput in %s:", output)
say("  norm_tables.csv             %s rows", number(nrow(table)))
say("  norm_tables_continuous.csv  norms per year of age")
say("  compact/, json/             compact tables and JSON norm file")
say("  reliability.csv             marginal reliability of the measurement model")
say("  run_info.json               versions and settings of the run")
print(rel, row.names = FALSE)

columns <- intersect(c("raw", "pctl_med", "T", "T_lo", "T_hi", "T_cond_lo", "T_cond_hi", "T_int_lo", "T_int_hi"),
                     names(table))
for (scale in c("self", "other")) {
  overall <- table[table$cell == "overall" & table$scale == scale, ]
  selection <- overall[round(overall$raw, 2) %in% c(2, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7), ]
  selection$pctl_med <- 100 * selection$pctl_med
  say("\n%s, total norms, selection: percentile rank, T score with norm band (T_lo, T_hi),",
      c(self = "Self-Certainty", other = "Other-Certainty")[[scale]])
  say("interval for fixed norm values (T_cond), and integrated interval (T_int):")
  print(round(selection[, columns], 1), row.names = FALSE)
}

# texts of the set of norms, in German and English
n_women <- sum(meta$gender == "f"); n_men <- sum(meta$gender == "m")
german_number <- function(x) format(x, big.mark = ".", decimal.mark = ",")
weighting <- if (!weighted) c("ungewichtet", "unweighted") else if (by_education)
  c("gewichtet auf die Bevölkerung nach Altersgruppe, Geschlecht und Schulabschluss",
    "weighted to the population by age group, gender, and school-leaving qualification") else
  c("gewichtet auf die Bevölkerung nach Altersgruppe und Geschlecht",
    "weighted to the population by age group and gender")
weights_note <- if (!weighted) c("", "") else if (by_education)
  c(paste0(" Die Gewichte passen die Stichprobe an Werte des Statistischen Bundesamts an: die Bevölkerung am ",
           "31.12.2021 nach Alter und Geschlecht und den Schulabschluss nach Altersgruppe im Mikrozensus 2022."),
    paste0(" The weights adjust the sample to figures of the Federal Statistical Office: the population on ",
           "December 31, 2021, by age and gender, and the school-leaving qualification by age group in the ",
           "Mikrozensus (the German microcensus) 2022.")) else
  c(" Die Gewichte passen die Stichprobe an die Bevölkerung am 31.12.2021 nach Alter und Geschlecht an (Statistisches Bundesamt).",
    " The weights adjust the sample to the population on December 31, 2021, by age and gender (Federal Statistical Office).")
same_note <- if (drop_straightliners)
  c(" Ohne die Personen mit derselben Antwort auf allen 20 Items.",
    " Without the persons who gave the same response on all 20 items.") else c("", "")
note <- c(
  paste0("Die Daten stammen aus einer noch unveröffentlichten Online-Befragung des Projekts JACUL der Universität ",
         "Kassel (Panel von Respondi, April 2022); eine zitierbare Quelle für die Daten gibt es noch nicht.",
         weights_note[1], same_note[1], " Bezugsgruppen sind die Gesamtstichprobe und sechs Altersgruppen; ",
         "Normen nach Geschlecht gibt es nicht, weil sich Frauen und Männer in beiden Skalen kaum unterscheiden."),
  paste0("The data come from a not yet published online survey of the JACUL project at the University of Kassel ",
         "(Respondi panel, April 2022); there is no citable source for the data yet.", weights_note[2], same_note[2],
         " Reference groups are the total sample and six age groups; there are no norms by gender because women ",
         "and men hardly differ on either scale."))
cat("\nTo use as a set of norms in the norm calculator (adapt the texts if needed):\n\n",
    "python3 tools/import_normpipe.py ", file.path(output, "norm_tables.csv"), " ",
    file.path(output, "run_info.json"), " \\\n",
    "    --instrument data/norms/camsq.json --version camsq --scale self --scale other --id normpipe \\\n",
    "    --short \"Daten: Projekt JACUL, Universität Kassel (2022)\" ",
    "--short-en \"Data: JACUL project, University of Kassel (2022)\" \\\n",
    "    --citation \"", citation, "\" \\\n",
    "    --sample \"Online-Panel-Befragung von 2022 (Quotenstichprobe nach Alter, Geschlecht und Schulabschluss), N = ",
    german_number(nrow(meta)), " (", german_number(n_women), " Frauen, ", german_number(n_men),
    " Männer) im Alter von 18 bis 70 Jahren, ", weighting[1], "\" \\\n",
    "    --sample-en \"Online panel survey from 2022 (quota sample by age, gender, and school-leaving qualification), N = ",
    number(nrow(meta)), " (", number(n_women), " women, ", number(n_men), " men) aged 18 to 70, ", weighting[2], "\" \\\n",
    "    --note \"", note[1], "\" \\\n",
    "    --note-en \"", note[2], "\" \\\n",
    "    --insert\n", sep = "")
