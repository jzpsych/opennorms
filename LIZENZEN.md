# Lizenzen

Dieses Projekt enthält Inhalte mit unterschiedlichen Bedingungen.

| Inhalt | Dateien | Bedingungen |
|---|---|---|
| Programmcode | `js/`, `tests/`, `werkzeuge/` | MIT-Lizenz (siehe unten) |
| PID-5-Normtabellen | `daten/pid5/normen/` | CC BY 4.0. Quelle: Zimmermann, J., Kerber, A., Kemper, C. J., & Weweck, K. (2026). *Getting the Personality Inventory for DSM-5 ready for clinical practice: Population-representative norms that embrace uncertainty* (Version 2) [Preprint]. https://doi.org/10.31234/osf.io/5hm43_v2; Tabellen archiviert unter https://doi.org/10.5281/zenodo.22280403. Die Dateien `alter_*.json` sind verlustfreie Umformungen der Tabellen `norms_*_age.rds`. |
| Publizierte Normtabellen weiterer Instrumente | `daten/normen/*.json` | Werte aus den in jeder Datei genannten Artikeln und Online-Supplementen (Zimmermann et al., 2015; Spitzer et al., 2021, zwei Artikel mit Online-Anhang; Zimmermann et al., 2020, Tabelle S4; Zimmermann et al., 2023, Tabelle S6). Die Rechte an den Artikeln liegen bei den Verlagen (Vandenhoeck & Ruprecht, Thieme, Karger, American Psychological Association). Übernommen sind nur die Zahlenwerte, jeweils mit Quellenangabe. |
| Auswertungsschlüssel PID-5 | `daten/pid5/skalen.json` | Itemzuordnung und Umpolungen nach den Auswertungsregeln der American Psychiatric Association, übernommen aus `pid5_platform.R`. Enthält keine Itemtexte. |
| Texte der Ergebnisdarstellung | `daten/pid5/texte_de.json` | übernommen aus `texts_de.json` des Repositorys pid5-norms-platform |
| Fragebögen und Begleitmaterial | `materialien/` | Bedingungen der Rechteinhaber, wie sie die Zeile „Rechte“ der jeweiligen Instrumentenseite nennt. Bei Übersetzungen und Adaptionen liegen die Rechte am Original bei den Originalautorinnen und -autoren. Der Fragebogen der PDS-ICD-11 (© Bach, Brown & Sellbom) und die Itemtexte des PID-5 (© American Psychiatric Association) sind hier nicht enthalten. |
| Seitentexte | `*.qmd` | © Fachgebiet Differentielle Psychologie, Universität Kassel (Lizenz noch festzulegen) |

## MIT-Lizenz (Programmcode)

Copyright (c) 2026 Fachgebiet Differentielle Psychologie, Universität Kassel

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
