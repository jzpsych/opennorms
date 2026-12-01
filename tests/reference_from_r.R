#!/usr/bin/env Rscript
# reference_from_r.R
# Erzeugt Referenzfälle mit dem Original-Skript pid5_platform.R der formr-Plattform,
# gegen die tests/compare_with_r.mjs die JavaScript-Auswertung prüft.
#
#   Rscript tests/reference_from_r.R
#   Rscript tests/reference_from_r.R ../pid5-norms-platform/assets 2000
#
# Argumente (optional):
#   1. Ordner "assets" des Repositorys pid5-norms-platform oder dessen URL
#      (Standard: GitHub, jzpsych/pid5-norms-platform, Zweig main)
#   2. Anzahl der Fälle (Standard 1000; altersgenaue Fälle dauern in R je ~0,3 s)
# Benötigt: R >= 4.0 und das Paket jsonlite. Schreibt tests/reference_cases.json.
#
# Getestet wird pf_run() unverändert. Damit die Normtabellen nicht für jeden Fall
# neu gelesen werden, wird nur pf_read_url() mit einem Zwischenspeicher umhüllt.

suppressPackageStartupMessages(library(jsonlite))

args   <- commandArgs(trailingOnly = TRUE)
quelle <- if (length(args) >= 1) args[1] else
  "https://raw.githubusercontent.com/jzpsych/pid5-norms-platform/main/assets/"
anzahl <- if (length(args) >= 2) as.integer(args[2]) else 1000L

skript_ordner <- local({
  a <- commandArgs(trailingOnly = FALSE)
  f <- sub("^--file=", "", a[grepl("^--file=", a)])
  if (length(f)) dirname(normalizePath(f)) else getwd()
})

versionen <- c("full", "sf", "bfplus_m", "bf")

# Bei einer URL alle benötigten Dateien einmal in einen temporären Ordner laden
if (grepl("^https?://", quelle)) {
  if (!grepl("/$", quelle)) quelle <- paste0(quelle, "/")
  lokal <- file.path(tempdir(), "pid5_assets")
  dir.create(lokal, showWarnings = FALSE)
  dateien <- c("pid5_platform.R", "texts_de.json",
               paste0("norms_", versionen, ".csv"), paste0("norms_", versionen, "_age.rds"))
  for (d in dateien) {
    ziel <- file.path(lokal, d)
    if (!file.exists(ziel)) utils::download.file(paste0(quelle, d), ziel, mode = "wb", quiet = TRUE)
  }
  quelle <- lokal
}
quelle <- normalizePath(quelle)
source(file.path(quelle, "pid5_platform.R"), encoding = "UTF-8")

pf_read_url <- local({
  ablage <- new.env()
  original <- pf_read_url
  function(base_url, file, reader) {
    schluessel <- paste(base_url, file)
    if (!exists(schluessel, envir = ablage, inherits = FALSE))
      assign(schluessel, original(base_url, file, reader), envir = ablage)
    get(schluessel, envir = ablage, inherits = FALSE)
  }
})

ziehe <- function(x) x[sample.int(length(x), 1)]

item_ids <- function(inst) {
  if (inst$item_numbering == "full") sort(unique(unlist(inst$facets))) else seq_len(inst$n_items)
}

felder <- c("scale", "level", "n_items", "n_answered", "sum", "raw", "T", "T_lo", "T_hi",
            "pctl", "extrap", "approx", "flag_missing", "flag_none", "flag_extrap")

zeilen <- function(df) {
  if (is.null(df)) return(NULL)
  lapply(seq_len(nrow(df)), function(i) {
    z <- lapply(felder, function(f) {
      v <- df[[f]][i]
      if (is.factor(v)) v <- as.character(v)
      v
    })
    names(z) <- felder
    z
  })
}

set.seed(20261029)
faelle <- vector("list", anzahl)
for (fid in seq_len(anzahl)) {
  version    <- ziehe(versionen)
  inst       <- pf_instruments[[version]]
  modus      <- ziehe(c("items", "summen"))
  rahmen     <- ziehe(c("overall", "cell", "age", "age"))
  geschlecht <- if (rahmen == "overall") ziehe(c(NA, "f")) else ziehe(c("f", "m", "f", "m", "d", NA))
  alter      <- ziehe(c(18, 19, 34, 35, 49, 50, 64, 65, 85, 86, 110, NA, sample(18:90, 6)))
  intro <- data.frame(frame = rahmen, gender = geschlecht, age = alter, stringsAsFactors = FALSE)

  fall <- list(id = fid, version = version, modus = modus, rahmen = rahmen,
               geschlecht = if (is.na(geschlecht)) NULL else geschlecht,
               alter = if (is.na(alter)) NULL else alter, kodierung = 0L)

  if (modus == "items") {
    ids <- item_ids(inst)
    gewichte <- list(c(.55, .3, .1, .05), c(.3, .3, .25, .15), c(.1, .2, .3, .4), rep(.25, 4))[[sample.int(4, 1)]]
    anteil_fehlend <- ziehe(c(0, 0, 0.02, 0.05, 0.15, 0.4))
    werte <- sample(1:4, length(ids), replace = TRUE, prob = gewichte)
    werte[runif(length(ids)) < anteil_fehlend] <- NA
    names(werte) <- paste0("pid5_", ids)
    if (!is.null(inst$facets) && runif(1) < 0.15) {
      f <- ziehe(names(inst$facets))
      werte[paste0("pid5_", inst$facets[[f]])] <- NA
    }
    if (runif(1) < 0.03) werte[] <- NA
    items <- as.data.frame(as.list(werte))
    ergebnis <- pf_run(version, "de", quelle, intro, items = items)
    fall$items <- as.list(werte)      # formr-Kodierung 1..4, NA = fehlend
    fall$kodierung <- 1L
  } else {
    ebene <- if (inst$report_facets) "facet" else "domain"
    keys  <- if (ebene == "facet") inst$facets else inst$domains
    kod   <- ziehe(c(0L, 1L))
    sc <- list(coding = kod)
    summen <- list()
    fehlend <- list()
    for (k in names(keys)) {
      ids <- keys[[k]]
      n <- if (is.numeric(ids)) length(ids) else sum(lengths(inst$facets[ids]))
      m <- if (runif(1) < 0.5) ziehe(c(0, 0, 0, 0, 1, 2, n)) else 0
      m <- min(m, n)
      a <- n - m
      s <- ziehe(0:(3 * a)) + (if (kod == 1L) a else 0)
      if (runif(1) < 0.03) s <- 4 * n   # oberhalb des Bereichs, wird begrenzt
      sc[[paste0("s_", k)]] <- s
      sc[[paste0("m_", k)]] <- m
      summen[[k]] <- s
      fehlend[[k]] <- m
    }
    scores <- as.data.frame(sc)
    ergebnis <- pf_run(version, "de", quelle, intro, scores = scores)
    fall$summen <- summen
    fall$fehlend <- fehlend
    fall$kodierung <- kod
  }

  if (!isTRUE(ergebnis$ok)) stop("pf_run meldet einen Fehler in Fall ", fid, ": ", ergebnis$message)
  fall$erwartet <- list(
    rahmen = list(frame = ergebnis$frame$frame, gender = ergebnis$frame$gender,
                  age_group = ergebnis$frame$age_group, hinweise = length(ergebnis$frame$notes)),
    domaenen = zeilen(ergebnis$domains),
    gesamt   = zeilen(ergebnis$total)[[1]],
    facetten = zeilen(ergebnis$facets))
  faelle[[fid]] <- fall
  if (fid %% 100 == 0) message(fid, " von ", anzahl, " Fällen")
}

ausgabe <- list(erzeugt_mit = paste0("pid5_platform.R ", pf_version_tag, " | ", R.version.string),
                faelle = faelle)
ziel <- file.path(skript_ordner, "reference_cases.json")
writeLines(toJSON(ausgabe, auto_unbox = TRUE, na = "null", null = "null", digits = NA), ziel, useBytes = TRUE)
message("Geschrieben: ", ziel)
