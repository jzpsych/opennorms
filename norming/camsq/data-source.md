# CAMSQ: data source of the norms

The norm sample of the CAMSQ comes from an online survey of the University of
Kassel (project JACUL) conducted in 2022 with members of an access panel. The
results of the survey are not yet published, so there is no citable source for
the data yet; the norms cite the CAMSQ and normpipe. The information on this
page comes from the documentation of the data extract and from the data set
itself. The data set is not public.

## Survey

| | |
|---|---|
| Conducted by | Universität Kassel, project JACUL, with SoSci Survey |
| Participants | online access panel of Respondi; quota sample by age, gender, and school-leaving qualification |
| Period | April 8 to 21, 2022 |
| Age, gender, and school-leaving qualification | from the panel's screening data |
| CAMSQ in the questionnaire | items 1 to 20 in the order of the original publication; responses from 1 ("nie" [never]) to 7 ("immer" [always]) |

## Sample

Of 1,483 records, the analysis sample of the survey keeps 1,010. In this
order, the following were excluded:

| Step | Criterion | Excluded | Remaining |
|---|---|---:|---:|
| 0 | records | | 1,483 |
| 1 | stopped before finishing the first page of the questionnaire | 69 | 1,414 |
| 2 | failed at least one of two attention checks (items with a prescribed response) | 172 | 1,242 |
| 3 | did not finish the questionnaire | 82 | 1,160 |
| 4 | took part twice (both records removed) | 2 | 1,158 |
| 5 | responded too fast: less than 1 second per item on at least one page | 117 | 1,041 |
| 6 | more than 20 identical consecutive responses in the HEXACO-60 | 31 | 1,010 |
| 7 | no match with the panel's screening data | 0 | 1,010 |

The criteria were set for the survey as a whole, not for the CAMSQ. Twenty
persons gave the same response on all 20 CAMSQ items. They stay in the
sample: because all items are keyed in the same direction, uniform responding
cannot be told apart from meant responses.

## Weighting

The data set has no weights. The norms use weights that rake the sample to
two population margins of the Federal Statistical Office (Destatis), in the
files of the folder `population/`:

1. **Age group × gender:** population of Germany on December 31, 2021, by
   single year of age (GENESIS table 12411-0006, update of the population
   figures on the basis of the 2011 census), ages 18 to 70.
2. **Age group × school-leaving qualification:** shares in the Mikrozensus
   (the German microcensus) 2022 among persons in households at their main
   residence (GENESIS table 12211-0100), applied to the population of each age
   group. The age groups of the table are 15–24, 25–34, …, 65–74 years; the
   norm age groups 18–24 and 65–70 take the shares of 15–24 and 65–74.
   Persons still at school and persons without information on the kind of
   qualification are left out of the shares.

The school-leaving qualification has three groups: none or
Volks-/Hauptschule (Mikrozensus: without a qualification, Haupt-
(Volks-)schulabschluss); Mittel-, Real-, or Handelsschule (Realschul- or
equivalent qualification, Polytechnische Oberschule); Abitur or
Fachhochschulreife (Fachhochschul- or Hochschulreife). The three persons
without a qualification are thus in one group with those with a
Volks-/Hauptschule qualification.

The raked weights are capped at their 99th percentile and raked again until
the margins hold. They range from 0.27 to 3.13; the effective sample size
according to Kish is 669.

Unweighted, the sample has too few young men and too many older men. Persons
with Abitur or Fachhochschulreife are overrepresented among those under 25 and
clearly underrepresented from age 35 on (in percent of each age group):

| Age | Abitur or FH-Reife, sample | Abitur or FH-Reife, population |
|---|---:|---:|
| 18–24 | 64.3 | 48.8 |
| 25–34 | 50.8 | 55.7 |
| 35–44 | 30.8 | 48.0 |
| 45–54 | 18.3 | 38.3 |
| 55–64 | 10.0 | 31.5 |
| 65–70 | 11.8 | 26.3 |

## Norm sample

The norms are based on the persons aged 18 to 70: *N* = 1,008 (520 women,
488 men). One person aged 75 and one person without a valid age are left out.
The reference groups are the total sample and six age groups (18–24, 25–34,
35–44, 45–54, 55–64, and 65–70 years). There are no norms by gender: The
standardized mean difference between women and men is −0.06 for
Self-Certainty and 0.13 for Other-Certainty (women minus men, unweighted).

The scale means are 5.25 (Self-Certainty, *SD* = 0.92) and 4.63
(Other-Certainty, *SD* = 0.97) unweighted, and 5.24 and 4.65 weighted.

## Variables

| Variable | Content |
|---|---|
| `CASE` | case number |
| `age` | age in years (panel screening) |
| `gender` | gender (1 = female, 2 = male; panel screening) |
| `education` | school-leaving qualification (1 = none or still at school, 2 = Volks-/Hauptschule, 3 = Mittel-, Real-, or Handelsschule, 4 = Abitur or Fachhochschulreife; panel screening) |
| `CQ01_01` to `CQ01_20` | CAMSQ items 1 to 20 |
