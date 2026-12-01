# Normen mit normpipe berechnen

Dieser Ordner enthält je Instrument, was nötig ist, um aus den Rohdaten einer
Normstichprobe mit [normpipe](https://github.com/jzpsych/normpipe) Normtabellen
zu berechnen und als Normgrundlage in den Normrechner zu übernehmen:

| Datei | Inhalt |
|---|---|
| `<instrument>/<instrument>.yml` | Konfiguration für normpipe: Items, Skala, Bezugsgruppen, Einstellungen |
| `<instrument>/normen_berechnen.R` | liest die Rohdaten, bildet die Normstichprobe, prüft sie und ruft normpipe auf |
| `<instrument>/datengrundlage.md` | Erhebung, Stichprobe, Ausschöpfung, Gewichtung und Variablen |
| `<instrument>/ergebnis/` | Tabellen des Laufs, aus dem die Normgrundlage im Rechner stammt: `norm_tables.csv`, `reliability.csv`, `run_info.json` |

Rohdaten und Ausgabeordner gehören nicht ins Repository. Rohdaten sind
Einzeldaten, und auch der Ausgabeordner enthält sie (`reference_scores.rds` und
`cache/`). `.gitignore` schließt `normierung/*/daten/` und
`normierung/*/ausgabe/` aus. Nach `ergebnis/` kommen nur die drei genannten
Dateien; sie enthalten Werte je Bezugsgruppe, keine Einzeldaten.

## Voraussetzungen

R ab Version 4.2, normpipe ab Version 1.0.0 und für SPSS-Dateien `haven`:

```r
remotes::install_github("jzpsych/normpipe")
```

Mit dem Paket `mirt` kalibriert normpipe das Messmodell damit; ohne `mirt`
verwendet es seinen eingebauten Schätzer. Welcher Schätzer lief, steht in
`run_info.json` unter `measurement_engine`. Die Ergebnisse unter `ergebnis/`
sind mit `mirt` gerechnet. `jsonlite` wird für den Vergleich mit
den publizierten Tabellen und für die JSON-Ausgabe gebraucht.

## IPO-16

```
Rscript normierung/ipo16/normen_berechnen.R
```

Ohne Angabe liest das Skript `normierung/ipo16/daten/R21_BENECKE.SAV`; ein
erstes Argument nennt eine andere SPSS- oder CSV-Datei. Was die Erhebung und
ihre Gewichte ausmacht, beschreibt [`ipo16/datengrundlage.md`](ipo16/datengrundlage.md).

Das Skript

1. bildet die Normstichprobe von Zimmermann et al. (2015): Personen mit
   höchstens zwei fehlenden Antworten (*N* = 2.502; 1.330 Frauen, 1.172 Männer),
2. prüft, dass sie die publizierten Normtabellen ergibt: Die T-Werte aus der
   ungewichteten kumulativen Häufigkeitsverteilung je Geschlecht und
   Altersgruppe stimmen mit allen 486 Werten in `daten/normen/ipo16.json`
   überein,
3. berechnet mit normpipe Normwerte für die zwölf Gruppen nach Geschlecht und
   Alter, für die Gesamtstichprobe und altersgenau je Geschlecht.

Der IPO-16-Mittelwert wird wie in der Publikation aus den beantworteten Items
gebildet, wenn höchstens zwei fehlen. Voreingestellt sind das Umfragegewicht,
die Prozentrangmitte und 1.000 Bootstrap-Ziehungen. Die publizierten Tabellen
sind ungewichtet berechnet; mit dem Gewicht beziehen sich die Normen auf die
Bevölkerung ab 14 Jahren, wie sie der Mikrozensus nach Haushaltsgröße, Alter,
Geschlecht und Bundesland beschreibt.

| Option | Wirkung |
|---|---|
| `--ungewichtet` | rechnet ohne das Umfragegewicht (Variable `gewicht`) |
| `--kumulativ` | Prozentrang als P(X ≤ x) wie in den publizierten Tabellen |
| `--schnell` | 100 Bootstrap-Ziehungen, zum Ausprobieren |
| `--nur-pruefen` | nur Schritt 1 und 2 |

Ein zweites Argument nennt den Ausgabeordner (Voreinstellung
`normierung/ipo16/ausgabe`).

### Ausgabe

| Datei | Inhalt |
|---|---|
| `norm_tables.csv` | je Bezugsgruppe und Mittelwert: Prozentrang und T-Wert mit Normband, Intervall bei festen Normwerten (`T_cond_lo`, `T_cond_hi`), integriertes Intervall (`T_int_lo`, `T_int_hi`), effektive Gruppengröße |
| `norm_tables_continuous.csv` | Normen je Geschlecht und Lebensjahr |
| `compact/`, `json/` | kompakte Tabellen und JSON-Normdatei |
| `reliability.csv` | marginale Reliabilität des Messmodells |
| `run_info.json` | Versionen und Einstellungen des Laufs |

### In den Normrechner übernehmen

Das Skript nennt am Ende den Aufruf von `werkzeuge/normpipe_uebernehmen.py`,
der aus `norm_tables.csv` und `run_info.json` eine Normgrundlage in
`daten/normen/ipo16.json` einträgt (siehe „Normen aus normpipe übernehmen“ im
README des Repositorys). Für die Grundlage im Rechner zuerst
`norm_tables.csv`, `reliability.csv` und `run_info.json` nach
`normierung/ipo16/ergebnis/` kopieren und das Werkzeug mit diesen Dateien
aufrufen; `node tests/normen.mjs` prüft dann, dass Rechner und Tabelle
übereinstimmen. Weicht ein neuer Lauf in Stichprobe oder Einstellungen ab,
auch die Texte zum IPO-16 anpassen (`rechner/ipo16.qmd`,
`instrumente/ipo.qmd`, die Übersicht in `normwerte.qmd`, jeweils mit der
englischen Schwester).

## Weiteres Instrument

Ordner anlegen, Konfiguration nach `vignette("instrument-config", package =
"normpipe")` schreiben und das Skript des IPO-16 als Vorlage nehmen: Spalten
des Datensatzes, Regel für die Stichprobe, Bezugsgruppen und, wo es publizierte
Tabellen gibt, den Vergleich damit anpassen.
