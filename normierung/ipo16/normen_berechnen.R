#!/usr/bin/env Rscript
# IPO-16: Normen mit normpipe aus den Rohdaten der Normstichprobe
#
# Aufruf, aus dem Hauptordner des Repositorys:
#
#   Rscript normierung/ipo16/normen_berechnen.R [Rohdaten] [Ausgabeordner] [Optionen]
#
#   [Rohdaten]       Datensatz der Bevölkerungsumfrage als SPSS-Datei (.sav) oder
#                    CSV-Datei. Voreinstellung: normierung/ipo16/daten/R21_BENECKE.SAV.
#                    Die Datei enthält Einzeldaten und gehört nicht ins Repository.
#   [Ausgabeordner]  Voreinstellung: normierung/ipo16/ausgabe
#
# Optionen:
#   --ungewichtet    ohne Umfragegewicht rechnen. Voreinstellung ist die
#                    gewichtete Stichprobe.
#   --kumulativ      Prozentrang als P(X <= x) wie in den publizierten Normen
#                    statt als Prozentrangmitte (Voreinstellung von normpipe)
#   --schnell        100 statt 1.000 Bootstrap-Ziehungen, zum Ausprobieren
#   --nur-pruefen    nur Stichprobe bilden und mit der Publikation vergleichen
#
# Datengrundlage: Repräsentativbefragung der deutschsprachigen Wohnbevölkerung
# ab 14 Jahren (USUMA GmbH im Auftrag der Universität Leipzig, Projekt 130101).
# 2.508 Interviews vom 20.04. bis 19.06.2013; mehrstufige Zufallsstichprobe im
# ADM-Stichprobensystem F2F (258 Flächen, Random Route, Zielperson per
# Schwedenschlüssel); Ausschöpfung 57,5 %. Die Fragebögen wurden nach den
# Angaben zur Person selbst ausgefüllt.
#
# Gewicht (Variable gewicht, Mittel 1): Anpassung der Haushaltsgrößen an den
# Mikrozensus, Designgewicht proportional zur Zahl der Personen ab 14 Jahren im
# Haushalt, danach iterative Anpassung an die Verteilung von Alter x Geschlecht
# (14 Zellen) und Bundesland im Mikrozensus.
#
# Das Skript
#   1. bildet die Normstichprobe wie Zimmermann et al. (2015): Personen mit
#      höchstens zwei fehlenden Antworten im IPO-16 (N = 2.502),
#   2. prüft, dass diese Stichprobe die publizierten Normtabellen ergibt
#      (T-Werte aus der ungewichteten kumulativen Häufigkeitsverteilung je
#      Geschlecht und Altersgruppe, verglichen mit daten/normen/ipo16.json),
#   3. berechnet mit normpipe und der Konfiguration ipo16.yml Normwerte je
#      Geschlecht und Altersgruppe, für die Gesamtstichprobe und altersgenau,
#      jeweils mit Normband, Intervall bei festen Normwerten und integriertem
#      Intervall,
#   4. schreibt die Tabellen in den Ausgabeordner und nennt den Aufruf, mit
#      dem werkzeuge/normpipe_uebernehmen.py daraus eine Normgrundlage für
#      den Normrechner macht.
#
# Braucht R (>= 4.2), normpipe (>= 1.0.0) und für SPSS-Dateien haven:
#   remotes::install_github("jzpsych/normpipe")
# Mit dem Paket mirt kalibriert normpipe das Messmodell damit; ohne mirt
# verwendet es seinen eingebauten Schätzer. Für die Prüfung in Schritt 2
# wird jsonlite gebraucht.

args <- commandArgs(trailingOnly = TRUE)
optionen <- args[startsWith(args, "--")]
pfade <- args[!startsWith(args, "--")]
bekannt <- c("--ungewichtet", "--kumulativ", "--schnell", "--nur-pruefen")
if (length(setdiff(optionen, bekannt)) > 0)
  stop("Unbekannte Option: ", paste(setdiff(optionen, bekannt), collapse = ", "))

# Ordner dieses Skripts (für ipo16.yml) und Hauptordner des Repositorys
skript <- sub("^--file=", "", grep("^--file=", commandArgs(FALSE), value = TRUE))
ordner <- if (length(skript) == 1) dirname(normalizePath(skript)) else file.path("normierung", "ipo16")
hauptordner <- normalizePath(file.path(ordner, "..", ".."))

rohdaten <- if (length(pfade) >= 1) pfade[1] else file.path(ordner, "daten", "R21_BENECKE.SAV")
if (!file.exists(rohdaten))
  stop("Rohdaten nicht gefunden: ", rohdaten,
       "\nAufruf: Rscript normierung/ipo16/normen_berechnen.R [Rohdaten] [Ausgabeordner] [Optionen]")
ausgabe <- if (length(pfade) >= 2) pfade[2] else file.path(ordner, "ausgabe")
gewichtet <- !("--ungewichtet" %in% optionen)
kumulativ <- "--kumulativ" %in% optionen
schnell <- "--schnell" %in% optionen

meldung <- function(...) cat(sprintf(...), "\n", sep = "")
zahl <- function(x) format(x, big.mark = ".", decimal.mark = ",")

# ---------------------------------------------------------------------------
# 1. Normstichprobe
# ---------------------------------------------------------------------------
# Variablen des Datensatzes: lfd (laufende Nummer), gewicht (Umfragegewicht),
# s2 (Geschlecht: 1 = männlich, 2 = weiblich), alter (in Jahren),
# q81_01 bis q81_16 (IPO-16, Antworten 1 bis 5; -1 = keine Angabe, -2 = Filter).

if (grepl("\\.sav$", rohdaten, ignore.case = TRUE)) {
  if (!requireNamespace("haven", quietly = TRUE)) stop('Für SPSS-Dateien wird das Paket haven gebraucht.')
  daten <- as.data.frame(haven::zap_labels(haven::read_sav(rohdaten, user_na = TRUE)))
} else {
  daten <- read.csv(rohdaten, fileEncoding = "UTF-8-BOM")
}
names(daten) <- tolower(names(daten))
itemspalten <- sprintf("q81_%02d", 1:16)
noetig <- c("lfd", "gewicht", "s2", "alter", itemspalten)
if (length(setdiff(noetig, names(daten))) > 0)
  stop("Im Datensatz fehlen die Spalten: ", paste(setdiff(noetig, names(daten)), collapse = ", "))

items <- daten[, itemspalten]
items[] <- lapply(items, as.numeric)
items[!is.na(items) & (items == -1 | items == -2)] <- NA
unerwartet <- setdiff(unique(unlist(items)), c(1:5, NA))
if (length(unerwartet) > 0)
  stop("Unerwartete Antwortwerte im IPO-16: ", paste(unerwartet, collapse = ", "))

max_fehlend <- 2
fehlend <- rowSums(is.na(items))
dabei <- fehlend <= max_fehlend
daten <- daten[dabei, ]
items <- items[dabei, ]
names(items) <- paste0("ipo", 1:16)

mittelwert <- rowMeans(items, na.rm = TRUE)
geschlecht <- ifelse(daten$s2 == 1, "m", ifelse(daten$s2 == 2, "f", NA))
altersgrenzen <- c(14, 21, 31, 41, 66, 76, Inf)
altersnamen <- c("u21", "21_30", "31_40", "41_65", "66_75", "ue75")
altersgruppe <- cut(daten$alter, altersgrenzen, labels = altersnamen, right = FALSE)

meldung("Normstichprobe: N = %s (%s Frauen, %s Männer), Alter %d bis %d Jahre",
        zahl(nrow(daten)), zahl(sum(geschlecht == "f")), zahl(sum(geschlecht == "m")),
        min(daten$alter), max(daten$alter))
meldung("IPO-16-Mittelwert: M = %.2f, SD = %.2f; %d Personen mit ein oder zwei fehlenden Antworten",
        mean(mittelwert), sd(mittelwert), sum(fehlend[dabei] > 0))
meldung("Ausgeschlossen: %d Personen mit mehr als %d fehlenden Antworten", sum(!dabei), max_fehlend)

# Die Angaben der Publikation; eine Abweichung heißt, dass der Datensatz ein
# anderer ist als der der Normierung.
stopifnot(
  "Die Stichprobe hat nicht N = 2.502" = nrow(daten) == 2502,
  "Die Stichprobe hat nicht 1.330 Frauen und 1.172 Männer" =
    sum(geschlecht == "f") == 1330 && sum(geschlecht == "m") == 1172,
  "Alter außerhalb der Altersgruppen" = !anyNA(altersgruppe),
  "Laufende Nummern sind nicht eindeutig" = !anyDuplicated(daten$lfd),
  "Gewichte fehlen oder sind nicht positiv" = !anyNA(daten$gewicht) && all(daten$gewicht > 0)
)

gewicht <- as.numeric(daten$gewicht)
meldung("Umfragegewicht: %.2f bis %.2f, Mittel %.2f; effektive Stichprobengröße nach Kish %s",
        min(gewicht), max(gewicht), mean(gewicht), zahl(round(sum(gewicht)^2 / sum(gewicht^2))))
meldung("IPO-16-Mittelwert gewichtet: M = %.2f", weighted.mean(mittelwert, gewicht))

# ---------------------------------------------------------------------------
# 2. Vergleich mit den publizierten Normtabellen
# ---------------------------------------------------------------------------
# Zimmermann et al. (2015), Anhang: T-Werte aus der relativen kumulativen
# Häufigkeit des Mittelwerts je Geschlecht und Altersgruppe, ungewichtet,
# auf ganze T-Werte gerundet.

publiziert_pruefen <- function() {
  datei <- file.path(hauptordner, "daten", "normen", "ipo16.json")
  if (!file.exists(datei) || !requireNamespace("jsonlite", quietly = TRUE)) {
    meldung("Vergleich mit der Publikation übersprungen (daten/normen/ipo16.json oder jsonlite fehlt).")
    return(invisible(NA))
  }
  quellen <- jsonlite::fromJSON(datei, simplifyVector = FALSE)$quellen
  quelle <- Filter(function(q) q$id == "zimmermann2015", quellen)[[1]]
  gruppen <- vapply(quelle$gruppen, function(g) g$id, "")
  verglichen <- 0; abweichend <- 0
  for (zeile in quelle$zeilen) {
    # Die Tabelle nennt den Mittelwert mit zwei Nachkommastellen; möglich sind Sechzehntel
    x <- round(zeile[[1]] * 16) / 16
    for (j in seq_along(gruppen)) {
      t_pub <- zeile[[j + 1]]
      if (is.null(t_pub)) next
      teile <- strsplit(gruppen[j], "_", fixed = TRUE)[[1]]
      g <- if (teile[1] == "w") "f" else "m"
      a <- paste(teile[-1], collapse = "_")
      werte <- mittelwert[geschlecht == g & altersgruppe == a]
      t_neu <- round(50 + 10 * qnorm(mean(werte <= x + 1e-9)))
      verglichen <- verglichen + 1
      if (!isTRUE(t_neu == t_pub)) abweichend <- abweichend + 1
    }
  }
  meldung("Vergleich mit Zimmermann et al. (2015): %d von %d publizierten T-Werten reproduziert",
          verglichen - abweichend, verglichen)
  if (abweichend > 0) stop("Die publizierten Normtabellen werden nicht reproduziert.")
  invisible(TRUE)
}
publiziert_pruefen()

if ("--nur-pruefen" %in% optionen) quit(save = "no")

# ---------------------------------------------------------------------------
# 3. Normen mit normpipe
# ---------------------------------------------------------------------------

if (!requireNamespace("normpipe", quietly = TRUE))
  stop('normpipe fehlt: remotes::install_github("jzpsych/normpipe")')
library(normpipe)
if (!requireNamespace("mirt", quietly = TRUE))
  meldung("Hinweis: mirt ist nicht installiert; normpipe verwendet seinen eingebauten Schätzer.")

inst <- read_instrument(file.path(ordner, "ipo16.yml"))
if (kumulativ) inst$uncertainty$pctl_convention <- "cumulative"
if (schnell) inst$uncertainty$n_boot <- 100

meta <- data.frame(id = as.integer(daten$lfd), gender = geschlecht, age = as.numeric(daten$alter))
if (gewichtet) meta$weight <- gewicht

# Der Mittelwert, den normpipe bildet, muss der der Publikation sein
stopifnot(isTRUE(all.equal(score_scales(items, inst)$ipo16_gesamt, unname(mittelwert))))

meldung("normpipe %s: %s, %s, %d Bootstrap-Ziehungen",
        as.character(packageVersion("normpipe")),
        if (gewichtet) "gewichtet" else "ungewichtet",
        if (kumulativ) "kumulativer Prozentrang" else "Prozentrangmitte",
        inst$uncertainty$n_boot)

# Quellenangabe der Normgrundlage: die Normstichprobe und normpipe
zitation <- paste0(
  "Zimmermann, J., Benecke, C., Hörz-Sagstetter, S., & Dammann, G. (2015). ",
  "Normierung der deutschsprachigen 16-Item-Version des Inventars der Persönlichkeitsorganisation (IPO-16). ",
  "Zeitschrift für Psychosomatische Medizin und Psychotherapie, 61(1), 5–18. ",
  "https://doi.org/10.13109/zptm.2015.61.1.5 ",
  "Zimmermann, J. (2026). normpipe: Population-referenced norms with two layers of uncertainty for any questionnaire ",
  "(R package version ", as.character(packageVersion("normpipe")), "). https://github.com/jzpsych/normpipe")

run_norming(inst, ref = list(meta = meta, items = items), out_dir = ausgabe,
            stages = c("calibrate", "norms", "continuous_norms", "intervals", "export"),
            citation = zitation)

# ---------------------------------------------------------------------------
# 4. Ergebnis
# ---------------------------------------------------------------------------

tabelle <- read.csv(file.path(ausgabe, "norm_tables.csv"))
rel <- read.csv(file.path(ausgabe, "reliability.csv"))
meldung("\nAusgabe in %s:", ausgabe)
meldung("  norm_tables.csv             %s Zeilen: %d Bezugsgruppen x %d Mittelwerte",
        zahl(nrow(tabelle)), length(unique(tabelle$cell)), length(unique(tabelle$raw)))
meldung("  norm_tables_continuous.csv  altersgenaue Normen je Geschlecht")
meldung("  compact/, json/             kompakte Tabellen und JSON-Normdatei")
meldung("  reliability.csv             marginale Reliabilität des Messmodells")
meldung("  run_info.json               Versionen und Einstellungen des Laufs")
print(rel, row.names = FALSE)

gesamt <- tabelle[tabelle$cell == "overall", ]
auswahl <- gesamt[gesamt$raw %in% c(1, 1.5, 2, 2.5, 3, 3.5, 4), ]
spalten <- intersect(c("raw", "pctl_med", "T", "T_lo", "T_hi", "T_cond_lo", "T_cond_hi", "T_int_lo", "T_int_hi"),
                     names(auswahl))
auswahl$pctl_med <- 100 * auswahl$pctl_med
meldung("\nGesamtnorm, Auswahl: Prozentrang, T-Wert mit Normband (T_lo, T_hi), Intervall bei festen")
meldung("Normwerten (T_cond) und integriertes Intervall (T_int):")
print(round(auswahl[, spalten], 1), row.names = FALSE)

art <- if (gewichtet) c("gewichtet nach Haushaltsgröße, Alter, Geschlecht und Bundesland",
                        "weighted by household size, age, gender, and federal state") else
  c("ungewichtet", "unweighted")
wie <- if (gewichtet) c("mit Umfragegewicht, ", "with the survey weight, ") else c("", "")
rang <- if (kumulativ) c("kumulativer Prozentrang", "cumulative percentile rank") else
  c("Prozentrangmitte statt kumulativem Prozentrang", "midpoint instead of cumulative percentile rank")
hinweis <- c(
  paste0("Dieselbe Stichprobe wie die publizierten Normen, neu ausgewertet: ", wie[1], rang[1],
         ", alle möglichen Mittelwerte von 1,00 bis 5,00 und zusätzlich die Gesamtstichprobe als Bezugsgruppe. ",
         "Die T-Werte weichen deshalb von den publizierten Tabellen ab."),
  paste0("The same sample as the published norms, reanalyzed: ", wie[2], rang[2],
         ", all possible mean scores from 1.00 to 5.00, and the total sample as an additional reference group. ",
         "The T scores therefore differ from the published tables."))
cat("\nAls Normgrundlage in den Normrechner übernehmen (Texte bei Bedarf anpassen):\n\n",
    "python3 werkzeuge/normpipe_uebernehmen.py ", file.path(ausgabe, "norm_tables.csv"), " ",
    file.path(ausgabe, "run_info.json"), " \\\n",
    "    --instrument daten/normen/ipo16.json --version ipo16 --skala gesamt --id normpipe \\\n",
    "    --kurz \"Daten: Zimmermann et al. (2015)\" --kurz-en \"Data: Zimmermann et al. (2015)\" \\\n",
    "    --zitation \"", zitation, "\" \\\n",
    "    --stichprobe \"bevölkerungsrepräsentative Umfrage von 2013, N = 2.502 (1.330 Frauen, 1.172 Männer), ", art[1], "\" \\\n",
    "    --stichprobe-en \"Population-representative survey from 2013, N = 2,502 (1,330 women, 1,172 men), ", art[2], "\" \\\n",
    "    --hinweis \"", hinweis[1], "\" \\\n",
    "    --hinweis-en \"", hinweis[2], "\" \\\n",
    "    --einfuegen\n", sep = "")
