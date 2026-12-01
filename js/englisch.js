// englisch.js – englische Texte der Rechner für sprache.js.
//
// Schlüssel ist der deutsche Text, wie er im Quelltext in t("…") steht; Wert
// ist die englische Fassung (amerikanische Schreibweise). Platzhalter in
// geschweiften Klammern bleiben unverändert. tests/sprache.mjs prüft, dass zu
// jedem t("…") ein Eintrag existiert, kein Eintrag verwaist ist und die
// Platzhalter übereinstimmen.

export default {
  // ------------------------------------------------------------------------
  // Aufbau des Rechners
  // ------------------------------------------------------------------------
  "Einstellungen": "Settings",
  "Eingabe": "Input",
  "Auswerten": "Calculate",
  "Beispielwerte eintragen": "Fill in example values",
  "Eine erfundene Person, um den Rechner auszuprobieren.": "A fictitious person, for trying out the calculator.",
  "Beispieldaten einer erfundenen Person": "Example data of a fictitious person",
  "Normgrundlage": "Norms",
  "Was steckt dahinter?": "About these norms",
  "Normgrundlage: Was steckt dahinter?": "About the norms",
  "Normwerte und Intervalle": "Norm values and intervals",
  "Was die Arten von Normwerten und Intervallen unterscheidet, steht unter {link}.":
    "For how the types of norm values and intervals differ, see {link}.",
  "Was die Arten von Punktwerten und Intervallen unterscheidet, erklärt die Seite {link}.":
    "For how the types of point values and intervals differ, see the page {link}.",
  "Alle Arten von Punktwerten und Intervallen: {link}": "All types of point values and intervals: {link}",
  "Bezugsgruppe der Normwerte": "Reference group for the norm values",
  "Alter der Person in Jahren": "Person's age in years",
  "Geschlecht der Person": "Person's gender",
  "weiblich": "female",
  "männlich": "male",
  "Bitte auswählen.": "Please select.",
  "Instrument": "Instrument",
  "Eingabe als": "Enter as",
  "Gesamtwert": "Total score",
  "Gesamtwert (Mittel- oder Summenwert)": "Total score (mean or sum score)",
  "Gesamtwert (Summenwert)": "Total score (sum score)",
  "Itemantworten vom Bogen übertragen": "Item responses from the questionnaire",
  "Mittelwert": "Mean",
  "Summenwert": "Sum score",
  "Summe": "Sum",
  "Summe der Itemantworten": "Sum of item responses",
  "{bezeichnung} (Mittelwert)": "{bezeichnung} (mean)",
  "{erklaerung}; möglich sind {bereich}.": "{erklaerung}; possible values are {bereich}.",
  "{von} bis {bis}": "{von} to {bis}",
  " bzw. ": " or ",
  "{n} Items": "{n} items",
  "Items": "Items",
  "Item {nr}": "Item {nr}",
  "Item {nr}, wird umgepolt": "Item {nr}, reverse-scored",
  "<sup>u</sup>": "<sup>r</sup>",
  "<sup>u</sup> markiert Items, die der Rechner umpolt.": "<sup>r</sup> marks items that the calculator reverse-scores.",
  "Items {von} bis {bis}: Eingabe {min} bis {max}": "Items {von} to {bis}: enter {min} to {max}",
  "(Punkte {punkte})": "(scored {punkte})",
  "{anzahl} von {n} Items beantwortet": "{anzahl} of {n} items answered",
  "Nach jeder Ziffer springt die Eingabe zum nächsten Item; mit den Pfeiltasten wechseln Sie zwischen den Feldern.":
    "After each digit, the cursor moves to the next item; use the arrow keys to move between fields.",
  "Schnelleingabe: alle Antworten als Ziffernfolge einfügen": "Quick entry: paste all responses as a string of digits",
  "Ziffern in der Reihenfolge der Items ({n} Stück), Leerzeichen und Kommas werden ignoriert. Fehlende Antworten als Punkt oder Bindestrich.":
    "Digits in item order ({n} in total); spaces and commas are ignored. Enter missing responses as a period or hyphen.",
  "Ziffern nacheinander, Leerzeichen und Kommas werden ignoriert. Fehlende Antworten als Punkt oder Bindestrich.":
    "Digits one after another; spaces and commas are ignored. Enter missing responses as a period or hyphen.",
  "Antworten als Ziffernfolge": "Responses as a string of digits",
  "Übernehmen": "Apply",
  "Chiffre oder Notiz für den Ausdruck": "Code or note for the printout",
  "Neue Auswertung": "New calculation",
  "Drucken oder als PDF speichern": "Print or save as PDF",
  "Tabelle als CSV speichern": "Save table as CSV",
  "Drucken, Speichern als PDF und CSV-Export sind in dieser Vorschau abgeschaltet; auf opennorms.org stehen sie hier.":
    "Printing, saving as PDF, and CSV export are turned off in this preview; on opennorms.org they appear here.",

  // ------------------------------------------------------------------------
  // Meldungen
  // ------------------------------------------------------------------------
  "Bitte die markierten Angaben prüfen.": "Please check the highlighted entries.",
  "Eingaben geändert: bitte erneut auswerten.": "Input changed: please calculate again.",
  "Bitte einen Wert eingeben.": "Please enter a value.",
  "Bitte eine Zahl eingeben.": "Please enter a number.",
  "Bitte das Alter in Jahren eingeben.": "Please enter the age in years.",
  "Bitte das Alter in ganzen Jahren eingeben.": "Please enter the age in whole years.",
  "Bitte die Antworten eintragen.": "Please enter the responses.",
  "Der Summenwert ist eine ganze Zahl.": "The sum score is a whole number.",
  "Der Summenwert liegt zwischen {min} und {max}.": "The sum score must be between {min} and {max}.",
  "Der Mittelwert liegt zwischen {min} und {max}.": "The mean score must be between {min} and {max}.",
  "Der eingegebene Mittelwert ist bei {items} vollständig beantworteten Items nicht möglich. Verwendet wird der nächste mögliche Wert.":
    "The mean entered is not possible with {items} fully answered items. The nearest possible value is used.",
  "Diese Eingabeart passt nicht zum Instrument.": "This type of input does not fit the instrument.",
  "Für dieses Instrument ist keine Itemeingabe hinterlegt.": "Item entry is not available for this instrument.",
  "Ungültige Eingabe bei Item {items} (erlaubt: {bereiche}).": "Invalid entry for item {items} (allowed: {bereiche}).",
  "Es fehlen Antworten bei Item {items}. Die Normen beruhen auf vollständig beantworteten Bögen; bitte alle Items eintragen.":
    "Responses are missing for item {items}. The norms are based on fully completed questionnaires; please enter all items.",
  "Für diese Normgrundlage gibt es diese Bezugsgruppe nicht.": "This reference group is not available for these norms.",
  "Keine Gesamtnorm vorhanden.": "No norms for the total sample are available.",
  "Keine Norm für dieses Geschlecht vorhanden.": "No norms are available for this gender.",
  "Für {alter} Jahre gibt es keine Normgruppe (Tabelle: {spanne} Jahre).":
    "There is no norm group for age {alter} (the table covers ages {spanne}).",
  "Unbekannte Normgrundlage.": "Unknown set of norms.",
  "Für dieses Instrument ist noch keine Normgrundlage verfügbar.": "No norms are available for this instrument yet.",
  "Noch nicht verfügbar.": "Not yet available.",
  "Normdaten konnten nicht geladen werden ({status})": "Norm data could not be loaded ({status})",
  "Der Rechner konnte nicht geladen werden ({meldung}). Bitte die Seite über einen Webserver öffnen, nicht als Datei.":
    "The calculator could not be loaded ({meldung}). Please open the page through a web server, not as a local file.",
  "Der Rechner konnte nicht geladen werden ({meldung}).": "The calculator could not be loaded ({meldung}).",
  "{pfad} konnte nicht geladen werden ({status}).": "{pfad} could not be loaded ({status}).",
  "Normtabellen werden geladen …": "Loading norm tables …",
  "Unbekannte Version: {version}": "Unknown version: {version}",
  "Unbekanntes Format der altersgenauen Normen": "Unknown format of the age-specific norms",

  // ------------------------------------------------------------------------
  // Beschreibung der Normgrundlage
  // ------------------------------------------------------------------------
  "Quelle": "Source",
  "Überblick": "Overview",
  "Art": "Type",
  "Punktwert": "Point value",
  "Verfahren": "Method",
  "Stichprobe": "Sample",
  "Bezugsgruppen": "Reference groups",
  "Bezugsgruppen: {liste}": "Reference groups: {liste}",
  "Intervall": "Interval",
  "Fundstelle": "Reference",
  "Hinweis": "Note",
  "Berechnet mit": "Computed with",
  "nach Geschlecht": "by gender",
  "nach Alter": "by age",
  "nach Geschlecht und Alter": "by gender and age",
  "gesamt": "overall",
  "Gesamtstichprobe": "Total sample",
  "{anzahl} Gruppen {titel}": "{anzahl} groups {titel}",
  "n = {von} bis {bis}": "n = {von} to {bis}",
  "effektives n = {n}": "effective n = {n}",
  "effektives n = {von} bis {bis}": "effective n = {von} to {bis}",
  "effektives n&nbsp;=&nbsp;{n}": "effective n&nbsp;=&nbsp;{n}",
  "Gemeinsame Metrik": "Common metric",
  "Mehr dazu:": "More on this:",
  "gemeinsame Metrik, {pw}": "common metric, {pw}",
  "Bayesianische Normen (normpipe)": "Bayesian norms (normpipe)",
  "{pw}, bayesianisch geschätzt": "{pw}, Bayesian estimate",
  "Mehrere Fragebögen zum selben Merkmal sind über ein gemeinsames IRT-Modell auf eine T-Skala gebracht, die auf die Allgemeinbevölkerung bezogen ist. So lassen sich Werte verschiedener Fragebögen vergleichen.":
    "Several questionnaires measuring the same trait are linked through a common IRT model to a T scale referenced to the general population. This makes scores from different questionnaires comparable.",
  "Die Normen sind mit normpipe berechnet. Das Verfahren schätzt die Verteilung der Rohwerte in jeder Bezugsgruppe bayesianisch und gibt an, wie genau die Normwerte sind.":
    "The norms were computed with normpipe. The method estimates the distribution of raw scores in each reference group with Bayesian methods and indicates how precise the norm values are.",
  "T-Werte aus der kumulativen Häufigkeitsverteilung": "T scores from the cumulative frequency distribution",
  "kumulative Häufigkeitsverteilung": "cumulative frequency distribution",
  "Der Prozentrang ist der Anteil der Normstichprobe mit gleichem oder niedrigerem Rohwert, der T-Wert der Wert der Normalverteilung mit diesem Prozentrang (Flächentransformation).":
    "The percentile rank is the proportion of the norm sample with the same or a lower raw score; the T score is the value of the normal distribution at this percentile rank (area transformation).",
  "T-Werte aus der Prozentrangmitte": "T scores from midpoint percentile ranks",
  "Prozentrangmitte": "midpoint percentile rank",
  "Der Prozentrang ist der Anteil der Normstichprobe mit niedrigerem Rohwert plus die Hälfte des Anteils mit gleichem Rohwert, der T-Wert der Wert der Normalverteilung mit diesem Prozentrang (Flächentransformation).":
    "The percentile rank is the proportion of the norm sample with a lower raw score plus half the proportion with the same raw score; the T score is the value of the normal distribution at this percentile rank (area transformation).",
  "Lineare T-Werte": "Linear T scores",
  "linear nach Mittelwert und Standardabweichung": "linear, from mean and standard deviation",
  "T = 50 + 10 × (Rohwert − Mittelwert) / Standardabweichung, mit Mittelwert und Standardabweichung der Normstichprobe. Die Form der Rohwertverteilung bleibt erhalten.":
    "T = 50 + 10 × (raw score − mean) / standard deviation, with the mean and standard deviation of the norm sample. The shape of the raw score distribution is preserved.",
  "Modellbasierte Schätzung des wahren Werts": "Model-based estimate of the true score",
  "modellbasiert": "model-based",
  "Ein Messmodell der Item-Response-Theorie schätzt aus dem Rohwert die Merkmalsausprägung der Person. Der T-Wert bezieht sich auf die Verteilung des Merkmals in der Bezugsgruppe: 50 ist ihr Mittelwert, 10 ihre Standardabweichung.":
    "An item response theory model estimates the person's trait level from the raw score. The T score refers to the distribution of the trait in the reference group: 50 is its mean, 10 its standard deviation.",
  "Prozentränge": "Percentile ranks",
  "Prozentrangtabelle": "percentile rank table",
  "Die Tabelle nennt zu Prozenträngen die zugehörigen Rohwerte. Der Rechner gibt den Prozentrang oder Prozentrangbereich des Rohwerts an.":
    "The table lists the raw scores that correspond to percentile ranks. The calculator reports the percentile rank or percentile rank range of the raw score.",
  "Konfidenzintervall um den geschätzten wahren Wert": "Confidence interval around the estimated true score",
  "Es berücksichtigt die Messungenauigkeit des Fragebogens; die Normwerte gelten dabei als fest.":
    "It accounts for the measurement error of the questionnaire; the norm values are treated as fixed.",
  "Integriertes Intervall": "Integrated interval",
  "Bereich für den wahren Wert der Person. Es berücksichtigt die Messungenauigkeit des Fragebogens und zusätzlich die Unsicherheit der Normwerte, die aus einer Stichprobe geschätzt sind.":
    "Range for the person's true score. It accounts for the measurement error of the questionnaire and, in addition, for the uncertainty of the norm values, which are estimated from a sample.",
  "{niveau}-%-Konfidenzintervall": "{niveau}% confidence interval",
  "integriertes {niveau}-%-Intervall": "integrated {niveau}% interval",
  "{niveau}-%-Intervall": "{niveau}% interval",
  "ohne Intervall": "no interval",
  "Keines. Die Tabelle nennt Punktwerte; die Messungenauigkeit des Fragebogens ist darin nicht abgebildet.":
    "None. The table gives point values; the measurement error of the questionnaire is not reflected in them.",
  "Die Tabelle nennt Punktwerte ohne Intervall; die Messungenauigkeit des Fragebogens ist darin nicht abgebildet.":
    "The table gives point values without intervals; the measurement error of the questionnaire is not reflected in them.",
  "Anteil der Normstichprobe mit gleichem oder niedrigerem Rohwert": "Proportion of the norm sample with the same or a lower raw score",
  "Anteil der Normstichprobe mit niedrigerem Rohwert plus die Hälfte des Anteils mit gleichem Rohwert":
    "Proportion of the norm sample with a lower raw score plus half the proportion with the same raw score",
  "Anteil der Bezugsgruppe mit niedrigerer Merkmalsausprägung als der für die Person geschätzte Wert, aus dem T-Wert über die Normalverteilung berechnet.":
    "Proportion of the reference group with a lower trait level than the one estimated for the person, computed from the T score via the normal distribution.",
  "{konvention}, aus der Normtabelle.": "{konvention}, from the norm table.",
  "{konvention}. Die Tabelle nennt T-Werte; der Rechner rechnet sie über die Normalverteilung in Prozentränge zurück.":
    "{konvention}. The table gives T scores; the calculator converts them back into percentile ranks via the normal distribution.",
  "Der Prozentrang ist aus dem T-Wert der Tabelle über die Normalverteilung zurückgerechnet und bei ganzzahligen T-Werten auf etwa zwei Punkte genau.":
    "The percentile rank is converted back from the table's T score via the normal distribution; with whole-number T scores, it is accurate to about two points.",
  "Der Prozentrang ist aus dem T-Wert der Tabelle über die Normalverteilung zurückgerechnet.":
    "The percentile rank is converted back from the table's T score via the normal distribution.",
  "Weil die Tabelle ganze T-Werte nennt, ist er auf etwa zwei Punkte genau.":
    "Because the table gives whole-number T scores, it is accurate to about two points.",
  "Der Prozentrang folgt aus dem T-Wert über die Normalverteilung, die das Messmodell für das Merkmal annimmt.":
    "The percentile rank follows from the T score via the normal distribution that the measurement model assumes for the trait.",
  "Nicht angegeben: Lineare T-Werte lassen sich nur bei normalverteilten Rohwerten in Prozentränge umrechnen.":
    "Not given: linear T scores can be converted into percentile ranks only if the raw scores are normally distributed.",
  "{quelle} Normtabellen: {link} ({lizenz}).": "{quelle} Norm tables: {link} ({lizenz}).",

  // ------------------------------------------------------------------------
  // Ergebnis
  // ------------------------------------------------------------------------
  "Ergebnis: {instrument}": "Result: {instrument}",
  "Eingabe: {eingabe}": "Input: {eingabe}",
  "Eingabe: {eingabe}, Kodierung {kodierung}": "Input: {eingabe}, coding {kodierung}",
  "Itemantworten ({beantwortet} von {n} Items)": "Item responses ({beantwortet} of {n} items)",
  "{modus} ({beantwortet} von {n} Items)": "{modus} ({beantwortet} of {n} items)",
  "Normgrundlage: {norm}": "Norms: {norm}",
  "Bezugsgruppe: {gruppe}": "Reference group: {gruppe}",
  "Ausgewertet am {datum}.": "Scored on {datum}.",
  "Werte": "Scores",
  "Ergebnistabelle": "Results table",
  "Skala": "Scale",
  "Rohwert": "Raw score",
  "T-Wert": "T score",
  "Prozentrang": "Percentile rank",
  "Einordnung": "Classification",
  "keine Normen": "no norms",
  "{n} Items, {art} {bereich}": "{n} items, {art} {bereich}",
  "Summe {summe} ÷ {items} = {mittel}": "Sum {summe} ÷ {items} = {mittel}",
  "in der Umrechnungstabelle als {roh} geführt": "listed in the conversion table as {roh}",
  "Prozentrang {pr}": "Percentile rank {pr}",
  "Prozentrang {von} bis {bis}": "Percentile rank {von} to {bis}",
  "Prozentrang zwischen {von} und {bis}": "Percentile rank between {von} and {bis}",
  "Prozentrang über {grenze}": "Percentile rank above {grenze}",
  "Prozentrang unter {grenze}": "Percentile rank below {grenze}",
  "zwischen {a} und {b}": "between {a} and {b}",
  "mindestens {g}": "at least {g}",
  "höchstens {g}": "at most {g}",
  "Mehrere Prozentränge der Tabelle haben denselben Skalenwert.": "Several percentile ranks in the table have the same scale value.",
  "Der Wert liegt zwischen zwei Zeilen der Tabelle, die in Schritten von fünf Prozenträngen geführt ist.":
    "The score lies between two rows of the table, which proceeds in steps of five percentile ranks.",
  "T&nbsp;{von} bis {bis}": "T&nbsp;{von} to {bis}",
  "T&nbsp;zwischen {von} und {bis}": "T&nbsp;between {von} and {bis}",
  "T-Wert {wert}": "T score {wert}",
  "T-Wert {wert}, Intervall {von} bis {bis}": "T score {wert}, interval {von} to {bis}",
  "Bereich von T {von} bis {bis}": "Range from T {von} to {bis}",
  "Lage auf der T-Skala von 20 bis 80: {beschreibung}": "Position on the T scale from 20 to 80: {beschreibung}",
  // Beschriftung der Bereiche in der Grafik zur T-Skala, kurz genug für die Bänder
  "Skala|leicht": "mild",
  "Skala|mäßig": "moderate",
  "Skala|stark erhöht": "severe",
  "leicht erhöht": "mildly elevated",
  "mäßig erhöht": "moderately elevated",
  "stark erhöht": "severely elevated",
  "Einordnung nach den üblichen Orientierungswerten: ab T 60 leicht, ab T 65 mäßig, ab T 70 stark erhöht.":
    "Classification by the usual guidelines: mildly elevated from T 60, moderately from T 65, severely from T 70.",
  "Der Rohwert {roh} kommt in der Tabelle nicht vor. Die benachbarten Zeilen sind {unten} (T&nbsp;{tUnten}) und {oben} (T&nbsp;{tOben}).":
    "The raw score {roh} does not appear in the table. The adjacent rows are {unten} (T&nbsp;{tUnten}) and {oben} (T&nbsp;{tOben}).",
  "Der Rohwert liegt unter dem niedrigsten Wert der Tabelle ({roh}).": "The raw score is below the lowest value in the table ({roh}).",
  "Der Rohwert liegt über dem höchsten Wert, den die Tabelle für diese Gruppe nennt ({roh}).":
    "The raw score is above the highest value the table lists for this group ({roh}).",
  "Der Rohwert liegt in einem sehr seltenen Bereich, in dem die Normen über die beobachteten Werte hinaus fortgeschrieben sind. Der Normwert ist dort besonders unsicher.":
    "The raw score lies in a very rare range in which the norms are extrapolated beyond the observed values. The norm value is particularly uncertain there.",
  "Für diese Gruppe enthält die Tabelle keine Werte.": "The table contains no values for this group.",
  "Die Normtabelle unterscheidet nur Frauen und Männer.": "The norm table distinguishes only women and men.",
  "Die Normtabelle unterscheidet nur Frauen und Männer. Für Personen, die sich keinem der beiden Geschlechter zuordnen, die Gesamtstichprobe als Bezugsgruppe wählen.":
    "The norm table distinguishes only women and men. For persons who identify with neither, choose the total sample as the reference group.",
  "Für die Subskalen gibt es keine Normen; angegeben sind ihre Rohwerte.": "There are no norms for the subscales; their raw scores are shown.",
  "So lesen Sie das Ergebnis": "How to read the result",
  "Der <b>T-Wert</b> beschreibt, wie der Rohwert im Vergleich zur Bezugsgruppe liegt: T&nbsp;50 entspricht dem Median der Bezugsgruppe, zehn T-Punkte einer Standardabweichung. Ab T&nbsp;60 gilt ein Wert üblicherweise als leicht, ab T&nbsp;65 als mäßig und ab T&nbsp;70 als stark erhöht.":
    "The <b>T score</b> describes where the raw score lies relative to the reference group: T&nbsp;50 corresponds to the median of the reference group, and ten T points to one standard deviation. A score from T&nbsp;60 is usually considered mildly elevated, from T&nbsp;65 moderately, and from T&nbsp;70 severely elevated.",
  "Der <b>Prozentrang</b> gibt an, {bedeutung}.": "The <b>percentile rank</b> indicates {bedeutung}.",
  "welcher Anteil der Bezugsgruppe einen niedrigeren oder gleichen Rohwert hat":
    "what proportion of the reference group has a lower or equal raw score",
  "welcher Anteil der Bezugsgruppe einen niedrigeren Rohwert hat, zuzüglich der Hälfte des Anteils mit gleichem Rohwert":
    "what proportion of the reference group has a lower raw score, plus half the proportion with the same raw score",
  "welcher Anteil der Bezugsgruppe eine niedrigere Merkmalsausprägung hat als die für die Person geschätzte":
    "what proportion of the reference group has a lower trait level than the one estimated for the person",
  "welcher Anteil der Bezugsgruppe einen niedrigeren oder gleichen Wert hat": "what proportion of the reference group has a lower or equal score",
  "Ein <b>Intervall</b> zeigt, wie genau ein Wert ist. Wo eine Normgrundlage keines liefert, ist der Wert trotzdem nur eine Schätzung. Kurze Fragebögen messen ungenauer als lange.":
    "An <b>interval</b> shows how precise a score is. Where a set of norms provides none, the score is still only an estimate. Short questionnaires measure less precisely than long ones.",
  "Normwerte unterstützen die fachkundige Interpretation. Sie stellen keine Diagnose.":
    "Norm values support expert interpretation. They do not constitute a diagnosis.",
  "Normen:": "Norms:",
  "Auswertung:": "Scoring:",
  "Open Norms, Normrechner {instrument}, Version {version} (opennorms.org). Berechnet im Browser; die Eingaben wurden nicht übertragen oder gespeichert.":
    "Open Norms, {instrument} norm calculator, version {version} (opennorms.org). Computed in the browser; the entries were neither transmitted nor stored.",

  // ------------------------------------------------------------------------
  // PID-5-Rechner
  // ------------------------------------------------------------------------
  "(Standard des PID-5)": "(PID-5 standard)",
  "Kodierung der Antworten": "Response coding",
  "Summenwerte der Skalen": "Scale sum scores",
  "Summenwerte der Domänen eintragen.": "Enter the domain sum scores.",
  "Summenwerte der Facetten eintragen.": "Enter the facet sum scores.",
  "{skala}: Summenwert": "{skala}: sum score",
  "{skala}: nicht beantwortete Items": "{skala}: unanswered items",
  "Wurden alle Items des Fragebogens beantwortet?": "Were all items of the questionnaire answered?",
  "Ja": "Yes",
  "Nein, einzelne Items fehlen": "No, some items are missing",
  "nicht beantwortet": "unanswered",
  "Antworten in der Reihenfolge des Papierbogens eintragen ({erlaubt}). Nicht beantwortete Items bleiben leer.":
    "Enter the responses in the order of the paper form ({erlaubt}). Leave unanswered items blank.",
  "Nach jeder Ziffer springt die Eingabe zum nächsten Item. Umgepolte Items so eintragen, wie sie angekreuzt wurden; die Umpolung übernimmt der Rechner.":
    "After each digit, the cursor moves to the next item. Enter reverse-keyed items as they were marked; the calculator reverse-scores them.",
  "Bitte ein ganzzahliges Alter zwischen {min} und {max} Jahren eingeben.": "Please enter a whole-number age between {min} and {max} years.",
  "Bitte den Summenwert eintragen.": "Please enter the sum score.",
  "Bitte eine ganze Zahl ab 0 eintragen.": "Please enter a whole number of 0 or more.",
  "Bei der Kodierung 1 bis 4 ist der Summenwert mindestens so groß wie die Zahl der beantworteten Items.":
    "With coding 1 to 4, the sum score is at least as large as the number of answered items.",
  "{anzahl} Eingabe(n) außerhalb des Bereichs {von} bis {bis} (rot markiert).":
    "Entries outside the range {von} to {bis}: {anzahl} (marked in red).",
  "Bitte mindestens eine Antwort eintragen.": "Please enter at least one response.",
  "Die Itemtexte stehen im Fragebogen.": "The item texts are in the questionnaire.",
  "Nr. im Bogen": "No. on form",
  "{quelle} Normtabellen: {link} ({lizenz}), Stand der Normdateien {datum}.":
    "{quelle} Norm tables: {link} ({lizenz}); norm files dated {datum}.",
  "Die Ergebnisse ersetzen keine klinische Beurteilung.": "The results do not replace a clinical assessment.",
  "{version} (entspricht {referenz})": "{version} (matches {referenz})",

  // CSV-Export
  "Ebene": "Level",
  "Domäne": "Domain",
  "Facette": "Facet",
  "Gesamt": "Total",
  "Items beantwortet": "Items answered",
  "Items gesamt": "Items total",
  "Intervall unten": "Interval lower",
  "Intervall oben": "Interval upper",
  "weniger als 80 % beantwortet": "less than 80% answered",
  "extrapoliert": "extrapolated",
  "ja": "yes",
  "nein": "no",
  "{instrument}; Bezugsgruppe: {gruppe}; Kodierung {kodierung}": "{instrument}; reference group: {gruppe}; coding {kodierung}",
  "Normen: {quelle} ({lizenz}); Rechner {version}": "Norms: {quelle} ({lizenz}); calculator {version}",
};
