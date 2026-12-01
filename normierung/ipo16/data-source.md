# IPO-16: data source of the norms

The norm sample of the IPO-16 comes from a representative survey of the
German-speaking resident population in Germany aged 14 and over, conducted in
2013. The information on this page is taken from the field report of the survey
institute, the questionnaire, and the analysis documents of the survey.

## Survey

| | |
|---|---|
| Commissioned by | Universität Leipzig, Abteilung für Medizinische Psychologie und Medizinische Soziologie |
| Survey institute | USUMA GmbH, Berlin (project 130101) |
| Population | German-speaking resident population in private households, aged 14 and over |
| Period | April 20 to June 19, 2013 (main wave until May 30 with 2,187 interviews, follow-up wave with 321) |
| Mode | face-to-face interview on personal details; the main part, including the IPO-16, as a self-completion questionnaire in the presence of the interviewer |
| Interviews | 2,508 analyzed interviews by 198 interviewers |
| IPO-16 in the questionnaire | question 81; responses from 1 ("trifft nie zu" [never true]) to 5 ("trifft immer zu" [always true]) |

## Sample

Multistage random sample in the ADM sampling system for face-to-face surveys
(F2F):

1. **Areas:** one net of 258 regional areas (210 in the old, 48 in the new
   federal states), drawn proportionally to the distribution of private
   households, stratified by districts and BIK types.
2. **Households:** random route from a starting address per area; every third
   household was listed until 17 addresses per area were fixed (4,386
   households).
3. **Target person:** random selection among the household members aged 14 and
   over with the Kish grid ("Schwedenschlüssel").

## Response

| | N | % |
|---|---:|---:|
| Gross sample | 4,386 | |
| Neutral losses (dwelling unoccupied, no person of the population) | 26 | |
| Net sample | 4,360 | 100.0 |
| Household not reached despite four visits | 563 | 12.9 |
| Household refused to give information | 591 | 13.6 |
| Target person not reached, away, or ill | 140 | 3.2 |
| Target person refused the interview | 540 | 12.4 |
| Interviews conducted | 2,526 | 57.9 |
| Interviews not usable | 18 | 0.4 |
| Interviews analyzed | 2,508 | 57.5 |

Of the interviews, 37.4% were checked in writing; all 495 replies confirmed the
interview.

## Weighting

The variable `gewicht` contains a weighting factor for each person (mean 1.00;
range 0.34 to 2.98). It is built in three steps:

1. **Household size:** adjustment of the distribution of household sizes to the
   Mikrozensus (the German microcensus). One-person households are
   underrepresented because they are less likely to be reached (35.0% instead
   of 40.4%).
2. **Design weight:** proportional to the number of persons aged 14 and over in
   the household, because only one person per household is interviewed.
3. **Adjustment at the person level:** iterative adjustment to the distribution
   of age × gender (seven age groups from 14–19 to 70+, 14 cells) and of
   federal state (Berlin split into West and East) in the Mikrozensus.

The weights thus compensate for the selection procedure and for nonresponse by
household size, age, gender, and federal state. Other characteristics such as
school-leaving qualification are not adjusted.

Unweighted and weighted, the sample is distributed as follows (in percent):

| Age | Men, unweighted | Men, weighted | Women, unweighted | Women, weighted |
|---|---:|---:|---:|---:|
| 14–19 | 2.7 | 3.5 | 2.1 | 3.3 |
| 20–29 | 5.8 | 7.1 | 7.3 | 6.8 |
| 30–39 | 6.4 | 6.9 | 6.8 | 6.7 |
| 40–49 | 8.1 | 9.6 | 9.8 | 9.2 |
| 50–59 | 9.5 | 8.3 | 9.2 | 8.3 |
| 60–69 | 7.3 | 6.1 | 8.3 | 6.4 |
| 70+ | 7.1 | 7.4 | 9.7 | 10.5 |

The weighted shares match the target values of the field report.

## Norm sample

The norms are based on the persons with at most two missing responses in the
IPO-16: *N* = 2,502 (1,330 women, 1,172 men), aged 14 to 92. Six persons with
more missing responses are excluded. With the weight, the effective sample size
according to Kish is 2,127.

The IPO-16 mean is 1.87 unweighted (*SD* = 0.62) and 1.88 weighted.

## Variables

| Variable | Content |
|---|---|
| `lfd` | serial number |
| `gewicht` | weighting factor |
| `s2` | gender (1 = male, 2 = female) |
| `alter` | age in years |
| `q81_01` to `q81_16` | IPO-16; −1 = no answer, −2 = filter |
| `b_land`, `gkbik`, `gkpol` | federal state, size of locality by BIK, and political size of locality |
| `s3a`, `s5` to `s13` | citizenship, marital status, partnership, employment, school-leaving qualification, religion, household, unemployment, income |
| `ipo16_fw`, `ipo_16` | number of missing responses and mean with at most one missing response, formed by the survey team; the script forms the mean itself |
