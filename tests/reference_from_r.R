#!/usr/bin/env Rscript
# reference_from_r.R
# Generates reference cases with the original script pid5_platform.R of the formr
# platform, against which tests/compare_with_r.mjs checks the JavaScript scoring.
#
#   Rscript tests/reference_from_r.R
#   Rscript tests/reference_from_r.R ../pid5-norms-platform/assets 2000
#
# Arguments (optional):
#   1. Folder "assets" of the repository pid5-norms-platform or its URL
#      (default: GitHub, jzpsych/pid5-norms-platform, branch main)
#   2. Number of cases (default 1000; age-specific cases take about 0.3 s each in R)
# Requires R >= 4.0 and the package jsonlite. Writes tests/reference_cases.json.
#
# pf_run() is tested unchanged. Only pf_read_url() is wrapped with a cache, so that
# the norm tables are not read again for every case.

suppressPackageStartupMessages(library(jsonlite))

args   <- commandArgs(trailingOnly = TRUE)
source_dir <- if (length(args) >= 1) args[1] else
  "https://raw.githubusercontent.com/jzpsych/pid5-norms-platform/main/assets/"
n_cases <- if (length(args) >= 2) as.integer(args[2]) else 1000L

script_dir <- local({
  a <- commandArgs(trailingOnly = FALSE)
  f <- sub("^--file=", "", a[grepl("^--file=", a)])
  if (length(f)) dirname(normalizePath(f)) else getwd()
})

versions <- c("full", "sf", "bfplus_m", "bf")

# For a URL, download all required files once into a temporary folder
if (grepl("^https?://", source_dir)) {
  if (!grepl("/$", source_dir)) source_dir <- paste0(source_dir, "/")
  local_dir <- file.path(tempdir(), "pid5_assets")
  dir.create(local_dir, showWarnings = FALSE)
  files <- c("pid5_platform.R", "texts_de.json",
             paste0("norms_", versions, ".csv"), paste0("norms_", versions, "_age.rds"))
  for (f in files) {
    target <- file.path(local_dir, f)
    if (!file.exists(target)) utils::download.file(paste0(source_dir, f), target, mode = "wb", quiet = TRUE)
  }
  source_dir <- local_dir
}
source_dir <- normalizePath(source_dir)
source(file.path(source_dir, "pid5_platform.R"), encoding = "UTF-8")

pf_read_url <- local({
  store <- new.env()
  original <- pf_read_url
  function(base_url, file, reader) {
    key <- paste(base_url, file)
    if (!exists(key, envir = store, inherits = FALSE))
      assign(key, original(base_url, file, reader), envir = store)
    get(key, envir = store, inherits = FALSE)
  }
})

draw <- function(x) x[sample.int(length(x), 1)]

item_ids <- function(inst) {
  if (inst$item_numbering == "full") sort(unique(unlist(inst$facets))) else seq_len(inst$n_items)
}

fields <- c("scale", "level", "n_items", "n_answered", "sum", "raw", "T", "T_lo", "T_hi",
            "pctl", "extrap", "approx", "flag_missing", "flag_none", "flag_extrap")

rows_of <- function(df) {
  if (is.null(df)) return(NULL)
  lapply(seq_len(nrow(df)), function(i) {
    r <- lapply(fields, function(f) {
      v <- df[[f]][i]
      if (is.factor(v)) v <- as.character(v)
      v
    })
    names(r) <- fields
    r
  })
}

set.seed(20261029)
cases <- vector("list", n_cases)
for (id in seq_len(n_cases)) {
  version <- draw(versions)
  inst    <- pf_instruments[[version]]
  mode    <- draw(c("items", "sums"))
  frame   <- draw(c("overall", "cell", "age", "age"))
  gender  <- if (frame == "overall") draw(c(NA, "f")) else draw(c("f", "m", "f", "m", "d", NA))
  age     <- draw(c(18, 19, 34, 35, 49, 50, 64, 65, 85, 86, 110, NA, sample(18:90, 6)))
  intro <- data.frame(frame = frame, gender = gender, age = age, stringsAsFactors = FALSE)

  case <- list(id = id, version = version, mode = mode, frame = frame,
               gender = if (is.na(gender)) NULL else gender,
               age = if (is.na(age)) NULL else age, coding = 0L)

  if (mode == "items") {
    ids <- item_ids(inst)
    weights <- list(c(.55, .3, .1, .05), c(.3, .3, .25, .15), c(.1, .2, .3, .4), rep(.25, 4))[[sample.int(4, 1)]]
    share_missing <- draw(c(0, 0, 0.02, 0.05, 0.15, 0.4))
    values <- sample(1:4, length(ids), replace = TRUE, prob = weights)
    values[runif(length(ids)) < share_missing] <- NA
    names(values) <- paste0("pid5_", ids)
    if (!is.null(inst$facets) && runif(1) < 0.15) {
      f <- draw(names(inst$facets))
      values[paste0("pid5_", inst$facets[[f]])] <- NA
    }
    if (runif(1) < 0.03) values[] <- NA
    items <- as.data.frame(as.list(values))
    result <- pf_run(version, "de", source_dir, intro, items = items)
    case$items <- as.list(values)      # formr coding 1..4, NA = missing
    case$coding <- 1L
  } else {
    level <- if (inst$report_facets) "facet" else "domain"
    keys  <- if (level == "facet") inst$facets else inst$domains
    coding <- draw(c(0L, 1L))
    sc <- list(coding = coding)
    sums <- list()
    missing <- list()
    for (k in names(keys)) {
      ids <- keys[[k]]
      n <- if (is.numeric(ids)) length(ids) else sum(lengths(inst$facets[ids]))
      m <- if (runif(1) < 0.5) draw(c(0, 0, 0, 0, 1, 2, n)) else 0
      m <- min(m, n)
      a <- n - m
      s <- draw(0:(3 * a)) + (if (coding == 1L) a else 0)
      if (runif(1) < 0.03) s <- 4 * n   # above the range, gets capped
      sc[[paste0("s_", k)]] <- s
      sc[[paste0("m_", k)]] <- m
      sums[[k]] <- s
      missing[[k]] <- m
    }
    scores <- as.data.frame(sc)
    result <- pf_run(version, "de", source_dir, intro, scores = scores)
    case$sums <- sums
    case$missing <- missing
    case$coding <- coding
  }

  if (!isTRUE(result$ok)) stop("pf_run reports an error in case ", id, ": ", result$message)
  case$expected <- list(
    frame = list(frame = result$frame$frame, gender = result$frame$gender,
                 age_group = result$frame$age_group, notes = length(result$frame$notes)),
    domains = rows_of(result$domains),
    total   = rows_of(result$total)[[1]],
    facets  = rows_of(result$facets))
  cases[[id]] <- case
  if (id %% 100 == 0) message(id, " of ", n_cases, " cases")
}

output <- list(created_with = paste0("pid5_platform.R ", pf_version_tag, " | ", R.version.string),
               cases = cases)
target <- file.path(script_dir, "reference_cases.json")
writeLines(toJSON(output, auto_unbox = TRUE, na = "null", null = "null", digits = NA), target, useBytes = TRUE)
message("Written: ", target)
