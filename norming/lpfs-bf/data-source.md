# LPFS-BF 2.0: data source of the norms

The norm sample of the LPFS-BF 2.0 (Spitzer et al., 2021) comes from a
population survey in Germany conducted in 2020 by the institute that also
conducted the survey of the IPO-16 norms. No field report of the survey is at
hand; the information on this page comes from the data set itself. Where it
goes beyond the data set, it is marked as an assumption.

## Survey

| | |
|---|---|
| Survey institute | USUMA GmbH, Berlin |
| Persons | aged 14 to 95 |
| Period | February 10 to April 25, 2020 (dates of the interviews in the data set) |
| Records | 2,504 with 2,503 different case numbers; case number 9 occurs twice, for two different persons |
| LPFS-BF 2.0 in the questionnaire | question 10; responses from 1 ("trifft überhaupt nicht zu" [not at all true]) to 4 ("trifft genau zu" [exactly true]) |

## Weighting (provisional)

The variable `gewicht` contains a weighting factor for each person (mean 1.00;
range 0.33 to 6.11). The data set does not document how it was built. Because
the survey comes from the same institute as the IPO-16 survey, the weight is
assumed to be built in the same way (see the
[IPO-16 data source](../ipo16/data-source.md#weighting)): adjustment of
household sizes to the Mikrozensus (the German microcensus), a design weight
proportional to the number of persons aged 14 and over in the household, and
an iterative adjustment to age × gender and federal state. **This meaning of
the weight is provisional** until the documentation of the survey is at hand.

The data agree with this assumption. With the weight, the share of one-person
households rises from 34.4% to 40.4%, the share of the eastern federal states
including East Berlin falls from 20.8% to 16.8%, and the age distribution
shifts toward the youngest and the oldest groups. The share with Abitur (the
German university entrance qualification) changes little (23.9% unweighted,
23.0% weighted), so school-leaving qualification is presumably not adjusted.

Unweighted and weighted, the 2,501 persons with a weight and a known age are
distributed as follows (in percent):

| Age | Men, unweighted | Men, weighted | Women, unweighted | Women, weighted |
|---|---:|---:|---:|---:|
| 14–19 | 1.7 | 3.4 | 1.3 | 3.2 |
| 20–29 | 6.8 | 7.1 | 6.4 | 6.5 |
| 30–39 | 7.8 | 7.5 | 7.4 | 7.2 |
| 40–49 | 8.0 | 7.3 | 8.8 | 7.2 |
| 50–59 | 10.0 | 9.2 | 11.2 | 9.3 |
| 60–69 | 9.0 | 6.9 | 7.4 | 7.3 |
| 70+ | 6.4 | 7.6 | 7.7 | 10.4 |

## Norm sample

The published norms (Spitzer et al., 2021, Table 5) are based on the persons
with complete responses on all 12 items and a known age: *N* = 2,470 (1,237
women, 1,233 men). Their age groups follow the age reached in 2020 (2020 minus
the year of birth). The variable `Age` gives the completed years on the day of
the interview and is one year lower for most persons.

The normpipe norms are based on the same persons without the one person who
has no weight (one of the two records with case number 9): *N* = 2,469 (1,237
women, 1,232 men), aged 14 to 95. Their age groups follow `Age`. With the
weight, the effective sample size according to Kish is 1,788.

The total score is 17.65 unweighted (*SD* = 6.15) and 17.75 weighted.

## Variables

| Variable | Content |
|---|---|
| `ID` | case number |
| `int_dat` | date of the interview |
| `gewicht` | weighting factor |
| `s2` | gender (1 = male, 2 = female) |
| `Age` | age in completed years on the day of the interview |
| `s3_1`, `s3_2` | month and year of birth (−1 = no answer) |
| `q10_1` to `q10_12` | LPFS-BF 2.0 |
| `LPFS_total`, `LPFS_selbst`, `LPFS_interpersonal` | total score and the scores of the subscales Self and Interpersonal, formed by the survey team for complete responses; the script forms the total score itself |
| `BSI_1` to `BSI_18`, `BSI_GSI` and the scale scores | Brief Symptom Inventory (BSI-18) |
| `ACE1` to `ACE10`, `ACE_Score` | adverse childhood experiences |
| `land`, `gkbik`, `gkpol` | federal state (Berlin split into West and East), size of locality by BIK, and political size of locality |
| `s4` to `s13`, `Familie`, `Partner`, `Schule`, `Beruf`, `Einkommen`, `Schicht` | marital status, partnership, household, citizenship, religion, school-leaving qualification, employment, occupation, income, and social class |
