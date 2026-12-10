# Licenses

This project contains content under different terms.

| Content | Files | Terms |
|---|---|---|
| Program code | `js/`, `tests/`, `tools/` | MIT License (see below) |
| PID-5 norm tables | `data/pid5/norms/` | CC BY 4.0. Source: Zimmermann, J., Kerber, A., Kemper, C. J., & Weweck, K. (2026). *Getting the Personality Inventory for DSM-5 ready for clinical practice: Population-representative norms that embrace uncertainty* (Version 2) [Preprint]. https://doi.org/10.31234/osf.io/5hm43_v2; tables archived at https://doi.org/10.5281/zenodo.22280403. The files `age_*.json` combine the norms by year of age of the files `norms_*_continuous.rds` with their integrated intervals from `norm_tables_by_age.csv`, without loss. |
| Published norm tables of other instruments | `data/norms/*.json` | Values from the articles and online supplements named in each file (Zimmermann et al., 2015; Spitzer et al., 2021, two articles with online appendix; Zimmermann et al., 2020, Table S4; Zimmermann et al., 2023, Table S6). The rights to the articles are held by the publishers (Vandenhoeck & Ruprecht, Thieme, Karger, American Psychological Association). Only the numerical values are included, each with its source. |
| PID-5 scoring key | `data/pid5/scales.json` | Item assignment and reverse scoring according to the scoring rules of the American Psychiatric Association, taken from `pid5_platform.R`. Contains no item texts. |
| Texts of the result display | `data/pid5/texts_de.json` | taken from `texts_de.json` of the repository pid5-norms-platform |
| Questionnaires and accompanying material | `materials/` | Terms of the rights holders as stated in the line "Rechte" ("Rights") of the respective instrument page. For translations and adaptations, the rights to the original are held by the original authors. The questionnaire of the PDS-ICD-11 (© Bach, Brown & Sellbom) and the item texts of the PID-5 (© American Psychiatric Association) are not included here. |
| Page texts | `*.qmd` | © Fachgebiet Differentielle Psychologie, Universität Kassel (license to be determined) |

## MIT License (program code)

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
