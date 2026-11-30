# Instrumentenportal (Prototyp)

Quarto-Website für die Instrumente des Fachgebiets Differentielle Psychologie,
Universität Kassel: Instrumentenseiten, eine filterbare Übersicht, ein
PID-5-Normwertrechner und Normwertrechner auf den Seiten von IPO-16,
LPFS-BF 2.0, SEFP-S, SASPD, PDS-ICD-11 und RFQ-6. Alles rechnet vollständig im Browser. Es gibt keinen
Server-Code, keine Datenbank und keine Abrufe bei fremden Servern.

## Aufbau

```
_quarto.yml                 Website-Einstellungen, Navigation
index.qmd                   Startseite
instrumente.qmd             Übersicht (Quarto-Listing aus den Instrumentenseiten)
instrumente/*.qmd           eine Seite je Instrument; Kopfdaten speisen die Übersicht
rechner/pid5.qmd            Rechnerseite (bindet js/pid5-rechner.js ein)
ueber.qmd, datenschutz.qmd, impressum.qmd
assets/portal.scss          Gestaltung (nur Systemschriften)
assets/rechner.css          Rechner und druckbarer Ergebnisbogen
assets/normen.css           Normwertrechner auf den Instrumentenseiten
js/pid5-kern.js             Auswertung: Skalenwerte, Bezugsgruppe, Normwerte (ohne Seitenbezug)
js/pid5-laden.js            lädt Schlüssel, Texte und Normtabellen
js/pid5-grafik.js           Profilgrafiken als SVG
js/pid5-rechner.js          Oberfläche
js/normen-kern.js           Normwerte aus publizierten Tabellen nachschlagen (ohne Seitenbezug)
js/normen-rechner.js        Oberfläche der Normwertrechner auf den Instrumentenseiten
daten/pid5/skalen.json      Auswertungsschlüssel (aus pid5_platform.R, ohne Itemtexte)
daten/pid5/texte_de.json    Texte der Ergebnisdarstellung (aus der formr-Plattform)
daten/pid5/normen/          Normtabellen (CC BY 4.0) und manifest.json mit Prüfsummen
daten/normen/*.json         je Instrument: Rohwert und eine oder mehrere Normgrundlagen
materialien/<instrument>/   Fragebögen und Begleitmaterial zum Herunterladen (Rechteklärung offen)
werkzeuge/                  Normdateien aus der Pipeline aufbereiten (nur Python-Standardbibliothek)
tests/                      Einheitstests und Abgleich mit dem Original-R-Skript
_vorlagen/instrument.qmd    Vorlage für neue Instrumentenseiten
```

## Ansehen und veröffentlichen

```
quarto preview              # lokale Vorschau mit automatischem Neuladen
quarto render               # erzeugt den Ordner _site/
```

`_site/` kann auf jeden Webserver kopiert werden, auch auf einen Server der
Universität; serverseitige Software ist nicht nötig. Der Rechner lädt seine
Tabellen per `fetch()`. Eine einzelne HTML-Datei, per Doppelklick geöffnet,
funktioniert deshalb nicht; immer über `quarto preview` oder einen Webserver
öffnen. Für GitHub Pages liegt eine Vorlage in `.github/workflows/`.

## Prüfen

```
node tests/einheit.mjs                      # Sekunden, ohne R
node tests/normen.mjs                       # publizierte Normtabellen der übrigen Instrumente
Rscript tests/referenz_aus_r.R              # Referenzfälle mit pid5_platform.R
node tests/vergleich_mit_r.mjs              # JavaScript gegen R
```

`referenz_aus_r.R` lädt `pid5_platform.R` und die Normdateien standardmäßig aus
dem GitHub-Repository `jzpsych/pid5-norms-platform`; als erstes Argument kann
stattdessen der lokale Ordner `assets/` angegeben werden, als zweites die Zahl
der Fälle. Benötigt wird R mit dem Paket `jsonlite`. Erwartet sind 0
Abweichungen. Liegt ein Rohwert genau zwischen zwei Zeilen einer Normtabelle
(nur bei fehlenden Items möglich), hängt die gewählte Zeile von Rundungsdetails
ab, in R sogar von der Rechnerarchitektur; solche Grenzfälle werden gesondert
gezählt.

## Normen aktualisieren

Nach einem Lauf der Normpipeline:

```
python3 werkzeuge/normen_vorbereiten.py <ordner-mit-norms_*.csv-und-norms_*_age.rds>
node tests/einheit.mjs && Rscript tests/referenz_aus_r.R && node tests/vergleich_mit_r.mjs
```

Die Tabellen `norms_<version>.csv` werden unverändert übernommen. Die
altersgenauen Normen werden verlustfrei in `alter_<version>.json` umgeformt:
Als Tabelle wären sie zu groß, und einzelne Dateien je Alter würden Alter und
Geschlecht der ausgewerteten Person über die abgerufene Adresse in den
Server-Protokollen sichtbar machen.

## Normwertrechner auf den Instrumentenseiten

Jede Datei `daten/normen/<instrument>.json` beschreibt den Rohwert (Summe oder
Mittelwert, Itemzahl, Wertebereich) und eine Liste von Normgrundlagen
(`quellen`). Eine Grundlage hat die Art `publiziert` (Tabelle aus dem Artikel)
oder `gemeinsame_metrik` (Zimmermann et al., 2020). Grundlagen mit
`"verfuegbar": false` erscheinen im Rechner als ausgegraute Option mit Begründung.
Die Tabellen sind unverändert übernommen; der Rechner interpoliert nicht.

Weitere Felder:

- `bezugsgruppen` kann `gesamt`, `geschlecht`, `alter` (nur Alter, PDS-ICD-11)
  und `geschlecht_alter` enthalten. Gruppen können eine eigene `fundstelle`
  tragen, etwa die Tabelle im Online-Anhang.
- `intervall` (nur bei einspaltigen Tabellen): `art: "grenzen"` mit Unter- und
  Obergrenze je Zeile (PDS-ICD-11, TGRM) oder `art: "standardfehler"` mit einem
  Standardfehler je Zeile, `faktor` (T-Punkte je Einheit des Standardfehlers) und
  `z` (gemeinsame Metrik, Tabelle S4). Der Rechner zeigt Wert und Intervall.
- `abgleich: "raster"`: Die Tabelle enthält jeden möglichen Rohwert. Der Rechner
  setzt den ungerundeten Wert auf den nächsten möglichen Wert (Summe ÷ Itemzahl)
  und nimmt die nächste Zeile. Nötig, weil Tabelle S4 Mittelwerte anders rundet
  (3,625 steht dort als 3,62) als die übrigen Normtabellen.
- `rohwert.summe_min` und `summe_max`, wenn die Items unterschiedliche
  Wertebereiche haben (PDS-ICD-11: 0 bis 32).

Der Faktor 7,766 für die gemeinsame Metrik ist aus Tabelle S4 abgeleitet: Über
alle 524 Zeilen gilt T = 55,684 + 7,766 × Theta (größte Abweichung 0,04 durch
Rundung). Der Standardfehler in T-Punkten ist daher 7,766 × SE(Theta).

Einbinden auf einer Instrumentenseite: im Kopf `css: ../assets/normen.css`, im Text

```
<div class="normen-rechner" data-instrument="<datei ohne .json>"></div>
<script type="module" src="../js/normen-rechner.js"></script>
```

Neue Tabellen werden mit Stichproben aus der gedruckten Tabelle in
`tests/normen.mjs` abgesichert.

## Inhalte pflegen

Neue Instrumentenseite: `_vorlagen/instrument.qmd` nach
`instrumente/<kuerzel>.qmd` kopieren und ausfüllen; sie erscheint automatisch in
der Übersicht. Ein Rechner für ein weiteres Instrument folgt dem Muster des
PID-5: Schlüssel als JSON, Normtabellen als CSV, Auswertung in einem eigenen
Kernmodul, Abgleich mit der R-Auswertung, die den publizierten Normen
zugrunde liegt.

## Abweichungen von der formr-Fassung

- Itemantworten werden nach der Nummer im Bogen eingegeben; Itemtexte enthält
  der Rechner nicht (Rechte der American Psychiatric Association). Die Liste
  der Items mit der höchsten Zustimmung nennt Nummer und Skala.
- Summenwerte sind Pflichtfelder. Bei der Kodierung 1 bis 4 meldet der Rechner
  Summen unterhalb der Zahl beantworteter Items als Fehler, statt sie stillschweigend
  auf 0 zu setzen.
- Zahlen mit Dezimalkomma; Intervalle als [untere Grenze; obere Grenze].
- Zusätzlich: Beispielperson zum Ausprobieren, Schnelleingabe einer
  Ziffernfolge, Export der Tabelle als CSV.

Lizenzen: siehe `LIZENZEN.md`.
