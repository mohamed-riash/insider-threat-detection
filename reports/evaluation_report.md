# Evaluation Against the Known Insiders

Generated from `results/evaluation/` (`python -m insider_threat run --stage evaluate`). The analysis is in
[`notebooks/12_evaluation.ipynb`](../notebooks/12_evaluation.ipynb), and the dashboard's **Model Evaluation** page
shows the same results.

## 1. Setup

CERT r4.2 lists 70 insiders (Scenario 1: 30, Scenario 2: 30, Scenario 3: 10) with the start and end of each
incident. A user-day is an **incident day** when it falls inside its user's incident dates: 1,364 of 330,452
user-days (0.41%).

The labels are used **only** here. No model, feature, weight or threshold was fitted on them. The scores are
judged as rankings, because that is how an analyst uses them (review from the top down):

* **ROC AUC**: the chance that a random positive scores above a random negative (0.5 = random, 1 = perfect).
* **Average precision (AP)**: the area under the precision-recall curve. A random ranking scores the base rate.
* **Hits in the top k**: how many insiders appear among the k highest-scoring users.

## 2. User level

| Measure | Result | Random |
| --- | ---: | ---: |
| ROC AUC | **0.891** | 0.500 |
| Average precision | **0.307** | 0.070 |
| Insiders in top 10 / 20 / 50 / 100 | 3 / 8 / 19 / 30 | 0.7 / 1.4 / 3.5 / 7 |

| User level | Users | Insiders |
| --- | ---: | ---: |
| Critical | 8 | 2 |
| High | 166 | 41 |
| Moderate | 113 | 20 |
| Low | 713 | 7 |

An analyst who reviews the 174 High and Critical users finds 43 of the 70 insiders (61%) after reviewing 17% of staff.

## 3. By scenario

| Scenario | Insiders | Median rank | Best rank | Top 100 | High/Critical | Peak ≤ 7 days from incident | Incident-day AUC |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1. After-hours USB use, upload to wikileaks.org | 30 | 54 | 8 | 24 | 28 | 30 (8 inside) | 0.71 |
| 2. Job hunting, then heavy thumb-drive copying | 30 | 202 | 20 | 2 | 11 | 22 (21 inside) | 0.80 |
| 3. Keylogger and mass email by an administrator | 10 | 184 | 1 | 4 | 4 | 6 (6 inside) | 0.97 |

**Is the peak day the right day?** The user score is the peak day, so the dashboard opens an investigation at
that day. For all 30 Scenario 1 insiders the peak is within 7 days of the labelled incident, usually 1-3 days
**before** it. This fits the scenario: the new after-hours USB use starts shortly before the upload. For Scenarios
2 and 3, 27 of the 40 peaks fall inside the incident and one more is within a week. The other 12 peak far from it
(up to about 270 days away),
so those users rank for other reasons. Among the 30 insiders in the overall top 100, 24 peak within a week of
their incident.

**Why Scenario 2 is hard.** Its incident lasts about two months, and the copying is a steady rise in an activity
that many employees perform every day. A single-day score cannot see a slow trend, although the incident days do
stand out somewhat (AUC 0.80).

**Why Scenario 3 is clear at day level but not user level.** The two incident days stand out sharply (AUC 0.97,
best rank 1), but the same administrators have other unusual days through the year that compete with them.

## 4. Day level

| Measure | Result | Random |
| --- | ---: | ---: |
| Daily risk score ROC AUC | **0.791** | 0.500 |
| Daily risk score average precision | 0.011 | 0.004 |
| Anomaly severity alone (ROC AUC) | 0.789 | |
| Behavioural deviation alone (ROC AUC) | 0.761 | |
| Association evidence alone (ROC AUC) | 0.549 | |

| Flagged days | Flagged | Incident days among them | Precision | Recall |
| --- | ---: | ---: | ---: | ---: |
| Isolation Forest anomalies (1% contamination) | 3,305 | 45 | 1.4% | 3.3% |
| High or Critical daily score | 5,474 | 70 | 1.3% | 5.1% |

Incident days are 3 times more common among flagged days than in the data overall, but most flagged days are
still ordinary. **The system should be used to rank people for review, not to raise automatic alerts.**
Association evidence adds little on its own because its patterns (USB and file copying, after hours) are
routine for many users. It is kept because it explains *what* combination happened on a day.

## 5. Design choices that the evaluation tested

| User score | ROC AUC | AP | Insiders in top 50 |
| --- | ---: | ---: | ---: |
| **Peak day (used)** | **0.891** | **0.307** | **19** |
| Mean of the top 3 days | 0.862 | 0.238 | 13 |
| Average day | 0.721 | 0.167 | 5 |
| Previous formula (0.5 average + 0.3 p90 + 0.2 high-day share) | 0.703 | 0.162 | 6 |
| 90th percentile day | 0.674 | 0.155 | 7 |

All five rows use the final daily scores. The first released version also replaced the user score with a
last-30-days score and used a percentile-rank anomaly severity. Measured on its own outputs, it reached a ROC AUC
of 0.710 with 7 insiders in the top 50, and 29 of the 70 insiders rated Low.

Two other checks:

* **Anomaly severity scale.** Percentile rank and linear scaling give the same incident-day ROC AUC (0.79), but
  the linear scale halves the number of High/Critical days (from 14,204 to 5,474), because ordinary days no longer
  receive 50 severity points.
* **Isolation Forest features.** Dropping `usb_disconnect_count` (a near copy of `usb_connect_count`) lowered the
  incident-day ROC AUC from 0.79 to 0.75, so the original 17 features were kept.

**Caution:** these comparisons were measured on the same labels used to report the results. The peak-day choice
was made for a structural reason (incidents are short) and its margin is large, but small differences
between the rows above should not be over-read.

## 6. Limitations

* `http.csv` (web browsing) is not used, and it holds Scenario 1's upload and Scenario 2's job searching.
* One synthetic dataset with 70 positives: the confidence interval on a user-level AUC of this size is roughly
  ±0.04.
* The personal baseline includes days after the one being scored (retrospective analysis).
