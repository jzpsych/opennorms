# IPO-16: Datengrundlage der Normierung

Die Normstichprobe des IPO-16 stammt aus einer Repräsentativbefragung der
deutschsprachigen Wohnbevölkerung in Deutschland ab 14 Jahren aus dem Jahr
2013. Die Angaben auf dieser Seite sind dem Feldbericht des
Erhebungsinstituts, dem Fragebogen und den Auswertungsunterlagen der Erhebung
entnommen.

## Erhebung

| | |
|---|---|
| Auftraggeber | Universität Leipzig, Abteilung für Medizinische Psychologie und Medizinische Soziologie |
| Erhebungsinstitut | USUMA GmbH, Berlin (Projekt 130101) |
| Grundgesamtheit | deutschsprachige Wohnbevölkerung in Privathaushalten ab 14 Jahren |
| Zeitraum | 20.04. bis 19.06.2013 (Hauptwelle bis 30.05. mit 2.187 Interviews, Nachfasswelle mit 321) |
| Erhebungsform | persönliches Interview zu den Angaben zur Person; der Hauptteil, darunter das IPO-16, als Fragebogen zum Selbstausfüllen im Beisein der Interviewerin oder des Interviewers |
| Interviews | 2.508 ausgewertete Interviews von 198 Interviewerinnen und Interviewern |
| IPO-16 im Fragebogen | Frage 81; Antworten von 1 („trifft nie zu“) bis 5 („trifft immer zu“) |

## Stichprobe

Mehrstufige Zufallsstichprobe im ADM-Stichprobensystem F2F:

1. **Flächen:** ein Netz mit 258 regionalen Flächen (210 in den alten, 48 in
   den neuen Bundesländern), proportional zur Verteilung der Privathaushalte
   gezogen, geschichtet nach Kreisen und BIK-Typen.
2. **Haushalte:** Random Route ab einer Startadresse je Fläche; jeder dritte
   Haushalt wurde aufgelistet, bis 17 Adressen je Fläche feststanden
   (4.386 Haushalte).
3. **Zielperson:** Zufallsauswahl unter den Haushaltsmitgliedern ab 14 Jahren
   mit dem Schwedenschlüssel.

## Ausschöpfung

| | N | % |
|---|---:|---:|
| Brutto-Ansatz | 4.386 | |
| Qualitätsneutrale Ausfälle (Wohnung unbewohnt, keine Person der Grundgesamtheit) | 26 | |
| Netto-Stichprobe | 4.360 | 100,0 |
| Haushalt trotz viermaligem Besuch nicht angetroffen | 563 | 12,9 |
| Haushalt verweigert Auskunft | 591 | 13,6 |
| Zielperson nicht angetroffen, verreist oder krank | 140 | 3,2 |
| Zielperson verweigert Interview | 540 | 12,4 |
| Durchgeführte Interviews | 2.526 | 57,9 |
| Nicht auswertbare Interviews | 18 | 0,4 |
| Ausgewertete Interviews | 2.508 | 57,5 |

Von den Interviews wurden 37,4 % schriftlich kontrolliert; alle 495
Rückantworten bestätigten das Interview.

## Gewichtung

Die Variable `gewicht` enthält für jede Person einen Gewichtungsfaktor
(Mittel 1,00; Spanne 0,34 bis 2,98). Er entsteht in drei Schritten:

1. **Haushaltsgröße:** Anpassung der Verteilung der Haushaltsgrößen an den
   Mikrozensus. Ein-Personen-Haushalte sind wegen der geringeren
   Antreffwahrscheinlichkeit zu selten vertreten (35,0 % statt 40,4 %).
2. **Designgewicht:** proportional zur Zahl der Personen ab 14 Jahren im
   Haushalt, weil je Haushalt nur eine Person befragt wird.
3. **Anpassung auf Personenebene:** iterative Anpassung an die Verteilung von
   Alter × Geschlecht (sieben Altersgruppen von 14–19 bis 70+, 14 Zellen) und
   von Bundesland (Berlin nach West und Ost getrennt) im Mikrozensus.

Die Gewichte gleichen damit das Auswahlverfahren und den Ausfall nach
Haushaltsgröße, Alter, Geschlecht und Bundesland aus. Nicht angepasst sind
weitere Merkmale wie der Schulabschluss.

Ungewichtet und gewichtet verteilt sich die Stichprobe so (in Prozent):

| Alter | Männer, ungewichtet | Männer, gewichtet | Frauen, ungewichtet | Frauen, gewichtet |
|---|---:|---:|---:|---:|
| 14–19 | 2,7 | 3,5 | 2,1 | 3,3 |
| 20–29 | 5,8 | 7,1 | 7,3 | 6,8 |
| 30–39 | 6,4 | 6,9 | 6,8 | 6,7 |
| 40–49 | 8,1 | 9,6 | 9,8 | 9,2 |
| 50–59 | 9,5 | 8,3 | 9,2 | 8,3 |
| 60–69 | 7,3 | 6,1 | 8,3 | 6,4 |
| 70+ | 7,1 | 7,4 | 9,7 | 10,5 |

Die gewichteten Anteile entsprechen den Sollwerten des Feldberichts.

## Normstichprobe

In die Normierung gehen die Personen mit höchstens zwei fehlenden Antworten im
IPO-16 ein: *N* = 2.502 (1.330 Frauen, 1.172 Männer), Alter 14 bis 92 Jahre.
Sechs Personen mit mehr fehlenden Antworten sind ausgeschlossen. Die effektive
Stichprobengröße nach Kish beträgt mit dem Gewicht 2.127.

Der IPO-16-Mittelwert beträgt ungewichtet 1,87 (*SD* = 0,62) und gewichtet
1,88.

## Variablen

| Variable | Inhalt |
|---|---|
| `lfd` | laufende Nummer |
| `gewicht` | Gewichtungsfaktor |
| `s2` | Geschlecht (1 = männlich, 2 = weiblich) |
| `alter` | Alter in Jahren |
| `q81_01` bis `q81_16` | IPO-16; −1 = keine Angabe, −2 = Filter |
| `b_land`, `gkbik`, `gkpol` | Bundesland, Ortsgröße nach BIK und politische Ortsgröße |
| `s3a`, `s5` bis `s13` | Staatsangehörigkeit, Familienstand, Partnerschaft, Erwerbstätigkeit, Schulabschluss, Religion, Haushalt, Arbeitslosigkeit, Einkommen |
| `ipo16_fw`, `ipo_16` | Zahl fehlender Antworten und Mittelwert bei höchstens einer fehlenden Antwort, vom Erhebungsteam gebildet; das Skript bildet den Mittelwert selbst |
