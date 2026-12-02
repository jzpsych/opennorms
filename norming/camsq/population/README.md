# Population figures for the weighting of the CAMSQ norms

Source: Statistisches Bundesamt (Destatis), GENESIS-Online, retrieved on
December 2, 2026. The values are transcribed from the result tables and checked
against sums computed from the same tables.

| File | GENESIS table | Content |
|---|---|---|
| `bevoelkerung_12411-0006.csv` | 12411-0006, Fortschreibung des Bevölkerungsstandes: "Bevölkerung: Deutschland, Stichtag, Altersjahre, Nationalität/Geschlecht/Familienstand" | persons by year of age (0 to 84, 85 and older) and gender on December 31, 2021 (update on the basis of the 2011 census) and on December 31, 2022 (on the basis of the 2022 census) |
| `schulabschluss_12211-0100.csv` | 12211-0100, Mikrozensus: "Bevölkerung ab 15 Jahren in Hauptwohnsitzhaushalten: Deutschland, Jahre, Geschlecht, Altersgruppen, Allgemeine Schulausbildung" | persons aged 15 and older in households at their main residence by general school-leaving qualification, gender, and age group, 2021 and 2022, in thousands |

The symbols in `schulabschluss_12211-0100.csv` are those of GENESIS: "/" no
value because the value is not reliable enough, "x" cell locked because a value
would not be meaningful, and a value in parentheses is of limited reliability
because it is statistically relatively uncertain. `compute_norms.R` counts "/"
and "x" as zero and uses values in parentheses as they are.
It uses the population on December 31, 2021, and the Mikrozensus 2022 (see
[../data-source.md](../data-source.md)).
