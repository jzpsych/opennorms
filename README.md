# Open Norms

Quarto-Website für [opennorms.org](https://opennorms.org): Seiten zu fünfzehn
Verfahren der Persönlichkeitsdiagnostik, eine filterbare Instrumentenliste und
Normrechner für PID-5 (mit PID-5-SF, PID5BF+M und PID-5-BF), IPO-16,
LPFS-BF 2.0, SEFP-S, SASPD, PDS-ICD-11 und RFQ-6, auf Deutsch und unter `/en/`
auf Englisch. Alles rechnet im Browser. Es gibt keinen Server-Code, keine
Datenbank, keine Cookies und keine Abrufe bei fremden Servern.

## Aufbau

```
_quarto.yml                 gemeinsame Website-Einstellungen, Vorschaubild
_quarto-de.yml, _quarto-en.yml  je Sprache: Beschreibung, Navigation, Fußzeile
*.en.qmd, *.en.ejs          englische Schwester jeder Seite und Vorlage (siehe Englische Fassung)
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
assets/favicon.svg          Symbol; assets/og-bild.png (og-bild.en.png) ist das Vorschaubild für geteilte Links
js/normen-kern.js           Normwerte nachschlagen (ohne Seitenbezug, läuft auch in Node)
js/normrechner.js           Oberfläche der Normrechner
js/pid5-kern.js             PID-5: Skalenwerte, Bezugsgruppe, Normwerte (ohne Seitenbezug)
js/pid5-laden.js            PID-5: lädt Schlüssel, Texte und Normtabellen
js/pid5-grafik.js           PID-5: Profilgrafiken als SVG
js/pid5-rechner.js          PID-5: Oberfläche
js/sprache.js               Sprache der Seite; t() und feld() wählen deutsche oder englische Texte
js/englisch.js              Wörterbuch der Rechner: deutscher Text → englischer Text
daten/normen/*.json         je Instrument: Rohwert, Itemeingabe und Normgrundlagen
daten/pid5/skalen.json      PID-5: Auswertungsschlüssel (aus pid5_platform.R, ohne Itemtexte)
daten/pid5/texte_de.json    PID-5: Texte der Ergebnisdarstellung (texte_en.json auf Englisch)
daten/pid5/normen/          PID-5: Normtabellen (CC BY 4.0) und manifest.json mit Prüfsummen
materialien/<instrument>/   Fragebögen und Begleitmaterial zum Herunterladen
normierung/<instrument>/    Normen mit normpipe aus Rohdaten berechnen: Konfiguration, Skript, Ergebnistabellen (ohne Rohdaten)
werkzeuge/                  Website erzeugen (rendern.py), Normtabellen aufbereiten (nur Python-Standardbibliothek)
tests/                      Prüfungen der Rechenkerne, Abgleich mit R, Klicktest der Website
_vorlagen/instrument.qmd    Vorlage für neue Instrumentenseiten
```

## Ansehen und veröffentlichen

```
quarto preview                  # lokale Vorschau der deutschen Fassung mit automatischem Neuladen
python3 werkzeuge/rendern.py    # erzeugt _site/ mit beiden Sprachen (englisch unter _site/en/)
```

`rendern.py` findet Quarto über den Suchpfad oder die Umgebungsvariable
`QUARTO`. `quarto render` allein erzeugt nur die deutsche Fassung, ohne
Sprachumschalter.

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
node tests/sprache.mjs                      # englische Texte der Rechner und Normdateien vollständig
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

Der Klicktest öffnet jede Seite der Sitemap, deutsch und englisch, und die
Fehlerseite bei 1280 und 390 Pixeln Breite. Er meldet Skriptfehler,
Konsolenmeldungen (auch fehlende Übersetzungen), fehlgeschlagene Abrufe,
Anfragen an andere Server, Cookies und Browserspeicher, Verstöße gegen WCAG 2.2
A/AA (axe-core), waagrechte Scrollleisten, fehlende oder doppelte
Hauptüberschriften, Links ins Leere und fehlende Sprungziele. Er prüft, dass es
jede Seite in beiden Sprachen gibt, dass sie ihre Sprache angibt und der
Sprachumschalter zur selben Seite in der anderen Sprache führt, und sucht auf
englischen Seiten nach deutschen Wörtern der Oberfläche. In jedem Rechner trägt er die
Beispielwerte ein und wertet jede Kombination aus Normgrundlage, Bezugsgruppe
und Geschlecht aus; Itemeingabe, Schnelleingabe und
Gesamtwerteingabe müssen dasselbe Ergebnis liefern. Neue Seiten und Rechner
erfasst er über die Sitemap von selbst.

```
python3 werkzeuge/rendern.py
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
Grundlage im Rechner. Jede dieser Angaben braucht ihre englische Fassung
(`--titel-en`, `--stichprobe-en` usw.); fehlt eine, bricht das Werkzeug ab.
Nur `--kurz-en` ist freiwillig, für Kurzbelege, die auf Englisch anders lauten.
Titel und Methode haben in beiden Sprachen eine Voreinstellung. `--help` listet
alle Optionen. Ohne `--einfuegen` schreibt das Werkzeug die Grundlage auf die
Standardausgabe.

Wie ein Lauf aus den Rohdaten einer Normstichprobe entsteht, zeigt der Ordner
`normierung/` am Beispiel des IPO-16 (siehe `normierung/README.md`).

## Englische Fassung

Jede Seite `<name>.qmd` und jede Vorlage `<name>.ejs` hat eine englische
Schwester `<name>.en.qmd` bzw. `<name>.en.ejs` im selben Ordner, auch die
eingebundenen Teile wie `_kacheln-rechner.en.qmd` und `rechner/_hinweise.en.qmd`;
`assets/og-bild.en.png` ist das englische Vorschaubild. Nur die Fehlerseite
`404.qmd` ist zweisprachig und gibt es einmal. `werkzeuge/rendern.py` erzeugt
zuerst die deutsche Fassung, kopiert das Projekt dann in einen temporären
Ordner, setzt dort die Schwestern an die Stelle der deutschen Dateien und
erzeugt mit `quarto render --profile en` die englische Fassung unter `_site/en/`.
Die Adressen bleiben gleich (`/instrumente/rfq.html` und
`/en/instrumente/rfq.html`). Danach setzt das Skript in jede Seite den
Sprachumschalter zur Gegenseite und `hreflang`-Verweise und führt die Sitemaps
zusammen. Fehlt eine Schwester, bricht es vor dem ersten Lauf ab.

Konventionen:

- Fragebogentexte bleiben deutsch. Antwortstufen stehen deutsch in
  Anführungszeichen, mit englischer Wiedergabe in eckigen Klammern; ganze
  deutsche Abschnitte tragen `lang="de"`. Literaturangaben bleiben unverändert.
- Impressum und Datenschutz verweisen darauf, dass die deutsche Fassung
  verbindlich ist.
- Die Rechner schreiben jeden angezeigten Text als `t("deutscher Text")`;
  `js/englisch.js` nennt die englische Fassung, mit denselben Platzhaltern in
  geschweiften Klammern. Braucht derselbe deutsche Text an einer Stelle eine
  andere Übersetzung, steht ein Stichwort davor: `t("Skala|stark erhöht")`
  zeigt auf Deutsch „stark erhöht“ und hat einen eigenen Eintrag.
- In den Normdateien steht neben jedem angezeigten Text die englische Fassung
  mit der Endung `_en` (`titel_en`, `stichprobe_en`, `name_en` der Gruppen
  usw.). `kurz`, `zitation` und `instrument` lauten in beiden Sprachen meist
  gleich und brauchen `_en` nur, wenn sie abweichen.
- Auf englischen Seiten exportiert der PID-5-Rechner CSV mit Komma als
  Trennzeichen und Dezimalpunkt.

`tests/sprache.mjs` prüft, dass jeder Text der Rechner übersetzt ist und kein
Eintrag des Wörterbuchs verwaist, dass die Normdateien alle englischen Felder
haben und dass `daten/pid5/texte_de.json` und `texte_en.json` dieselben
Schlüssel tragen. Fehlt im Browser trotzdem eine Übersetzung, bleibt der
deutsche Text stehen, und die Konsole meldet es; der Klicktest zählt das als
Fehler.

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
  `instrumente/<kuerzel>.qmd` und `_vorlagen/instrument.en.qmd` nach
  `instrumente/<kuerzel>.en.qmd` kopieren und ausfüllen; die Seite erscheint
  automatisch in der Instrumentenliste beider Sprachen.
- **Neuer Rechner:** Normdatei `daten/normen/<instrument>.json` mit den
  englischen Feldern anlegen, eine bestehende Rechnerseite samt englischer
  Schwester nach `rechner/<instrument>.qmd` und `rechner/<instrument>.en.qmd`
  kopieren und anpassen, auf der Instrumentenseite `rechner: "<instrument>"`
  eintragen und den Knopf „Normwert berechnen“ setzen, die Kachel in
  `_kacheln-rechner.qmd` und `_kacheln-rechner.en.qmd` ergänzen und Stichproben
  der Tabelle in `tests/normen.mjs` aufnehmen.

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
