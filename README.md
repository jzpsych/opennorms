# Open Norms

Quarto-Website für [opennorms.org](https://opennorms.org): Seiten zu vierzehn
Verfahren der Persönlichkeitsdiagnostik, eine filterbare Instrumentenliste und
Normrechner für PID-5 (mit PID-5-SF, PID5BF+M und PID-5-BF), IPO-16,
LPFS-BF 2.0, SEFP-S, SASPD, PDS-ICD-11 und RFQ-6. Alles rechnet im Browser. Es
gibt keinen Server-Code, keine Datenbank, keine Cookies und keine Abrufe bei
fremden Servern.

## Aufbau

```
_quarto.yml                 Website-Einstellungen, Navigation, Fußzeile, Vorschaubild
index.qmd                   Startseite
instrumente.qmd             Instrumentenliste (Listing mit Filtern aus _listing-instrumente.ejs)
instrumente/*.qmd           eine Seite je Instrument; die Kopfdaten speisen die Liste
rechner/index.qmd           Übersicht der Normrechner, Erläuterung der Normgrundlagen
normwerte.qmd               Arten von Punktwerten und Intervallen, Übersicht der Normgrundlagen
rechner/<instrument>.qmd    eine Seite je Rechner; rechner/_hinweise.qmd enthält die gemeinsamen Hinweise
_kacheln-rechner.qmd        Kacheln der Rechner für Startseite und Übersicht
ueber.qmd, impressum.qmd, datenschutz.qmd, 404.qmd
assets/portal.scss          Gestaltung (nur Systemschriften)
assets/rechner.css          Rechner und druckbarer Ergebnisbogen
assets/favicon.svg          Symbol; assets/og-bild.png ist das Vorschaubild für geteilte Links
js/normen-kern.js           Normwerte nachschlagen (ohne Seitenbezug, läuft auch in Node)
js/normrechner.js           Oberfläche der Normrechner
js/pid5-kern.js             PID-5: Skalenwerte, Bezugsgruppe, Normwerte (ohne Seitenbezug)
js/pid5-laden.js            PID-5: lädt Schlüssel, Texte und Normtabellen
js/pid5-grafik.js           PID-5: Profilgrafiken als SVG
js/pid5-rechner.js          PID-5: Oberfläche
daten/normen/*.json         je Instrument: Rohwert, Itemeingabe und Normgrundlagen
daten/pid5/skalen.json      PID-5: Auswertungsschlüssel (aus pid5_platform.R, ohne Itemtexte)
daten/pid5/texte_de.json    PID-5: Texte der Ergebnisdarstellung
daten/pid5/normen/          PID-5: Normtabellen (CC BY 4.0) und manifest.json mit Prüfsummen
materialien/<instrument>/   Fragebögen und Begleitmaterial zum Herunterladen
werkzeuge/                  Normtabellen aufbereiten (nur Python-Standardbibliothek)
tests/                      Prüfungen der Rechenkerne, Abgleich mit R, Klicktest der Website
_vorlagen/instrument.qmd    Vorlage für neue Instrumentenseiten
```

## Ansehen und veröffentlichen

```
quarto preview              # lokale Vorschau mit automatischem Neuladen
quarto render               # erzeugt den Ordner _site/
```

`_site/` kann auf jeden Webserver kopiert werden; serverseitige Software ist
nicht nötig. Die Rechner laden ihre Tabellen per `fetch()`. Eine einzelne
HTML-Datei, per Doppelklick geöffnet, funktioniert deshalb nicht; immer über
`quarto preview` oder einen Webserver öffnen.

Veröffentlicht wird über GitHub Pages mit dem Workflow
`.github/workflows/pruefen-und-veroeffentlichen.yml`. Bei jedem Pull Request
laufen alle Prüfungen (siehe unten), einschließlich des Klicktests der fertigen
Website. Nach dem Zusammenführen in `main` laufen sie erneut; erst wenn alle
bestanden sind, wird die Website veröffentlicht.

## Prüfen

```
node tests/einheit.mjs                      # PID-5-Kern, Sekunden, ohne R
node tests/normen.mjs                       # Normdateien: Aufbau, Tabellenwerte, Itemeingabe
node tests/normpipe.mjs                     # Übernahme von normpipe-Normtabellen (braucht python3)
Rscript tests/referenz_aus_r.R              # Referenzfälle mit pid5_platform.R
node tests/vergleich_mit_r.mjs              # JavaScript gegen R
node tests/klicktest.mjs <adresse>          # fertige Website im Browser
```

`tests/normen.mjs` prüft jede Datei in `daten/normen/` auf ihren Aufbau, die
Tabellenwerte gegen Stichproben, die direkt aus den gedruckten Tabellen
abgelesen wurden, und die Itemeingabe gegen von Hand gerechnete Fälle.

`referenz_aus_r.R` lädt `pid5_platform.R` und die Normdateien standardmäßig aus
dem GitHub-Repository `jzpsych/pid5-norms-platform`; als erstes Argument kann
stattdessen der lokale Ordner `assets/` angegeben werden, als zweites die Zahl
der Fälle. Benötigt wird R mit dem Paket `jsonlite`. Erwartet sind 0
Abweichungen. Liegt ein Rohwert genau zwischen zwei Zeilen einer Normtabelle
(nur bei fehlenden Items möglich), hängt die gewählte Zeile von Rundungsdetails
ab, in R sogar von der Rechnerarchitektur; solche Grenzfälle werden gesondert
gezählt.

### Klicktest

Der Klicktest öffnet jede Seite der Sitemap und die Fehlerseite bei 1280 und
390 Pixeln Breite. Er meldet Skriptfehler, fehlgeschlagene Abrufe, Anfragen an
andere Server, Cookies und Browserspeicher, Verstöße gegen WCAG 2.2 A/AA
(axe-core), waagrechte Scrollleisten, fehlende oder doppelte Hauptüberschriften,
Links ins Leere und fehlende Sprungziele. In jedem Rechner trägt er die
Beispielwerte ein und wertet jede Kombination aus Normgrundlage, Bezugsgruppe
und Geschlecht aus; Itemeingabe, Schnelleingabe und
Gesamtwerteingabe müssen dasselbe Ergebnis liefern. Neue Seiten und Rechner
erfasst er über die Sitemap von selbst.

```
quarto render
npm install --no-save --no-package-lock playwright@1.63.0 axe-core@4.10.2
npx playwright install chromium
(cd _site && python3 -m http.server 8000 --bind 127.0.0.1) &
node tests/klicktest.mjs http://127.0.0.1:8000/
```

## Normdateien

Jede Datei `daten/normen/<instrument>.json` (`formatversion` 2) beschreibt den
Rohwert des Instruments und eine oder mehrere Normgrundlagen. Der Rechner
`rechner/<instrument>.qmd` bindet sie mit
`<div class="normrechner" data-instrument="<instrument>">` ein.

**Rohwert** (`rohwert`): `bezeichnung`, `art` (`summe` oder `mittelwert`),
`items`, `item_min`, `item_max`, `dezimalen`, `erklaerung`; `summe_min` und
`summe_max`, wenn die Items unterschiedliche Wertebereiche haben (PDS-ICD-11:
0 bis 32). Die Itemeingabe (`itemeingabe`) enthält:

- `bloecke`: Items mit gleichem Antwortformat, je mit `items` (Nummern im
  Bogen) und `werte` (Bereich der Eingabe). `punkte` ordnet jeder Eingabe ihre
  Punktzahl zu, etwa 2-1-0-1-2 bei den bipolaren Items der PDS-ICD-11; ohne
  `punkte` zählt die Eingabe selbst.
- `umgepolt`: Nummern der umzupolenden Items (min + max − Eingabe).
- `subskalen`: Skalen, die der Rechner als Rohwerte ohne Normen ausgibt
  (`id`, `name`, `items`, `art`).
- `hinweis`: Text über den Eingabefeldern; `beispiel`: Antworten der
  erfundenen Beispielperson.

**Normgrundlagen** (`quellen`): Jede Grundlage erscheint im Rechner als
Auswahl, mit einer Beschreibung unter „Was steckt dahinter?“ und mit Quelle im
Ergebnis.

- Herkunft und Beschreibung: `id`, `titel`, `kurz`, `zitation`, `fundstelle`,
  `stichprobe`, `n`, `methode`, `hinweis`. `art` ist `publiziert`,
  `gemeinsame_metrik` oder `normpipe`. `grundlage` bestimmt den erklärenden
  Text: `verteilung` (beobachtete Verteilung der Normstichprobe), `modell`
  (IRT-Modell), `gemeinsame_metrik` oder `bayes` (normpipe).
- Punktwert: Bei `grundlage` `modell` und `gemeinsame_metrik` ist der T-Wert
  eine modellbasierte Schätzung des wahren Werts. Bei T-Werten aus einer
  Verteilung (`verteilung`, `bayes`) nennt `prozentrang` die Konvention:
  `kumulativ` (Anteil mit gleichem oder niedrigerem Rohwert) oder `mitte`
  (Anteil mit niedrigerem Rohwert plus die Hälfte des Anteils mit gleichem
  Rohwert); `transformation: "linear"` kennzeichnet lineare T-Werte aus
  Mittelwert und Standardabweichung. Den Prozentrang im Ergebnis nimmt der
  Rechner aus `prozentraenge` (normpipe) oder rechnet ihn aus dem T-Wert über
  die Normalverteilung zurück; bei linearen T-Werten nennt er keinen. Die Arten
  erklärt die Seite `normwerte.qmd`.
- Tabelle: `kennwert` (`T` oder `PR`), `dezimalen_kennwert`,
  `bezugsgruppen` (`gesamt`, `geschlecht`, `alter`, `geschlecht_alter`),
  `gruppen` (je `id`, `name`, `geschlecht`, `alter` als [von, bis] mit `null`
  für offen, `n` oder `n_eff`, auf Wunsch eine eigene `fundstelle`), `spalten`
  (Gruppen in der Reihenfolge der Tabellenspalten) und `zeilen` (Rohwert, dann
  ein Wert je Spalte; `null`, wo die Tabelle keinen Wert nennt). Bei
  `richtung: "kennwert_zu_rohwert"` führt die Tabelle Prozentränge mit den
  zugehörigen Rohwerten (RFQ).
- `abgleich: "raster"`: Die Tabelle enthält jeden möglichen Rohwert. Der Rechner
  setzt den ungerundeten Wert auf den nächsten möglichen Wert (Summe ÷ Itemzahl)
  und nimmt die passende Zeile. Nötig, weil Tabelle S4 der gemeinsamen Metrik
  Mittelwerte anders rundet (3,625 steht dort als 3,62) als die übrigen
  Normtabellen.
- Intervall: höchstens eines je Normgrundlage, in `intervall` mit `typ`
  (`individuell`: Konfidenzintervall um den geschätzten wahren Wert bei festen
  Normwerten, gilt ohne Angabe; `integriert`: zusätzlich die Unsicherheit der
  Normwerte), `art` (`grenzen`: Unter- und Obergrenze je Zeile;
  `standardfehler`: Standardfehler je Zeile mit `faktor` für die Umrechnung in
  T-Punkte und `z`), `niveau`, `werte` (bei `je_spalte: true` je Zeile und
  Gruppe) und `erklaerung` (wie das Intervall berechnet ist). Ein Intervall
  nur für die Unsicherheit des Normwerts (Normband) wird nicht übernommen.
- Mit `"verfuegbar": false` und `grund` erscheint eine Grundlage ausgegraut
  mit Begründung.

Publizierte Tabellen sind unverändert übernommen; der Rechner interpoliert
nicht, sondern nennt bei Lücken die benachbarten Zeilen. Neue Tabellen werden
mit Stichproben aus der gedruckten Tabelle in `tests/normen.mjs` abgesichert.

Der Faktor 7,766 für die gemeinsame Metrik ist aus Tabelle S4 abgeleitet: Über
alle 524 Zeilen gilt T = 55,684 + 7,766 × Theta (größte Abweichung 0,04 durch
Rundung). Der Standardfehler in T-Punkten ist daher 7,766 × SE(Theta).

## Normen aus normpipe übernehmen

[normpipe](https://github.com/jzpsych/normpipe) schreibt die Normtabellen eines
Laufs nach `norm_tables.csv` und die Angaben zum Lauf nach `run_info.json`.
`werkzeuge/normpipe_uebernehmen.py` macht daraus eine Normgrundlage:

```
python3 werkzeuge/normpipe_uebernehmen.py <lauf>/norm_tables.csv <lauf>/run_info.json \
    --instrument daten/normen/<instrument>.json --version <version> --skala <skala> \
    --id <quellen-id> --zitation "…" --einfuegen
node tests/normen.mjs
```

`--version` und `--skala` wählen die Tabelle aus `norm_tables.csv`. Das Werkzeug
übernimmt T-Werte, Prozentränge, die Prozentrangkonvention, das Intervallniveau
und die effektiven Gruppengrößen, dazu ein Intervall und die Marken für
extrapolierte Werte. `--intervall` wählt das Intervall: `integriert`
(Voreinstellung, `T_int_lo`/`T_int_hi`), `individuell` (bei festen Normwerten,
`T_cond_lo`/`T_cond_hi`) oder `keines`. Das Normband `T_lo`/`T_hi` wird nicht
übernommen. Bezugsgruppen nach Geschlecht und Altersgruppen werden aus
den Zellen von normpipe abgeleitet. normpipe zählt die Antworten ab 0; die
Rohwerte werden auf den Bereich des Instruments verschoben, und beide Enden
müssen dabei übereinstimmen. Weitere Angaben (`--titel`, `--kurz`,
`--fundstelle`, `--stichprobe`, `--methode`, `--hinweis`) beschreiben die
Grundlage im Rechner; `--help` listet alle Optionen. Ohne `--einfuegen` schreibt
das Werkzeug die Grundlage auf die Standardausgabe.

## PID-5-Normen aktualisieren

Nach einem Lauf der PID-5-Normpipeline:

```
python3 werkzeuge/normen_vorbereiten.py <ordner-mit-norms_*.csv-und-norms_*_age.rds>
node tests/einheit.mjs && Rscript tests/referenz_aus_r.R && node tests/vergleich_mit_r.mjs
```

Die Tabellen `norms_<version>.csv` werden unverändert übernommen. Die
altersgenauen Normen werden verlustfrei in `alter_<version>.json` umgeformt:
Als Tabelle wären sie zu groß, und einzelne Dateien je Alter würden Alter und
Geschlecht der ausgewerteten Person über die abgerufene Adresse in den
Server-Protokollen sichtbar machen.

## Inhalte pflegen

- **Neue Instrumentenseite:** `_vorlagen/instrument.qmd` nach
  `instrumente/<kuerzel>.qmd` kopieren und ausfüllen; sie erscheint
  automatisch in der Instrumentenliste.
- **Neuer Rechner:** Normdatei `daten/normen/<instrument>.json` anlegen,
  eine bestehende Rechnerseite nach `rechner/<instrument>.qmd` kopieren und
  anpassen, auf der Instrumentenseite `rechner: "<instrument>"` eintragen und
  den Knopf „Normwert berechnen“ setzen, die Kachel in `_kacheln-rechner.qmd`
  ergänzen und Stichproben der Tabelle in `tests/normen.mjs` aufnehmen.

## PID-5-Rechner und formr-Fassung

- Itemantworten werden nach der Nummer im Bogen eingegeben; Itemtexte enthält
  der Rechner nicht (Rechte der American Psychiatric Association). Die Liste
  der Items mit der höchsten Zustimmung nennt Nummer und Skala.
- Summenwerte sind Pflichtfelder. Bei der Kodierung 1 bis 4 meldet der Rechner
  Summen unterhalb der Zahl beantworteter Items als Fehler, statt sie
  stillschweigend auf 0 zu setzen.
- Zahlen mit Dezimalkomma; Intervalle als untere–obere Grenze und Prozentränge
  wie in den übrigen Rechnern.
- Zusätzlich: Beispielperson zum Ausprobieren, Schnelleingabe einer
  Ziffernfolge, Export der Tabelle als CSV.

Lizenzen: siehe `LIZENZEN.md`.
