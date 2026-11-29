# Insider Threat Detection & Behavioral Analysis: Final Report

## 1. Problem

Insiders who misuse legitimate access are hard to catch with rules, because most of what they do looks like
normal work. This project asks a narrower question: **using only routine activity logs, can unsupervised
behavioural analysis put the people and days worth reviewing at the top of an analyst's list, and explain why?**

## 2. Data

CERT Insider Threat Test Dataset r4.2 (synthetic): 1,000 employees over 17 months (January 2010 to May 2011),
4.3 million logon, USB, file and email events, and a list of 70 insiders across three scenarios. Web browsing
(`http.csv`), LDAP and psychometric data were not used. See [eda_report.md](eda_report.md) for the data profile.

## 3. Approach

1. **Cleaning** ([cleaning_report.md](cleaning_report.md)): validation, ISO timestamps, de-duplication, raw files untouched.
2. **Features**: 330,452 user-days × 18 behavioural counts (logon, USB, file, email; after-hours and weekend variants).
3. **Three unsupervised views of each day:**
   * K-Means (K = 8, silhouette 0.330) groups similar days and gives context ([clustering_report.md](clustering_report.md)).
   * Isolation Forest scores how isolated each day is ([anomaly_report.md](anomaly_report.md)).
   * Apriori finds rare, strong combinations of risky behaviours and scores the days that match them
     ([association_report.md](association_report.md)).
4. **Behavioural deviation**: a robust z-score of each feature against the user's own history and against all users.
5. **Hybrid risk score**: daily score = 0.40 anomaly severity + 0.35 deviation + 0.25 pattern evidence; the user
   score is the user's **peak** daily score ([methodology.md](methodology.md)).
6. **Evaluation** against the 70 labelled insiders, used only for measurement ([evaluation_report.md](evaluation_report.md)).
7. **Dashboard**: a React + TypeScript single-page application backed by a FastAPI service, with nine pages
   covering monitoring, investigation, each model, evaluation and reporting.

Everything from step 2 onward runs as one reproducible pipeline (`python -m insider_threat run`, about four
minutes). It is covered by unit tests, API tests and CI.

## 4. Results

| Measure | Result | Random |
| --- | ---: | ---: |
| User ranking ROC AUC | 0.89 | 0.50 |
| Insiders in the top 50 / top 100 users | 19 / 30 of 70 | 3.5 / 7 |
| Insiders rated High or Critical | 43 of 70 | |
| Incident-day ROC AUC | 0.79 | 0.50 |
| Isolation Forest anomalies that are incident days | 1.4% | 0.4% |

* **Scenario 1** (after-hours USB use and a leak; incidents of 1-11 days) is found best: median rank 54 of
  1,000, and 24 of 30 insiders are in the top 100. Every one of them peaks within a week of the incident, usually
  just before it, when the new after-hours USB use begins.
* **Scenario 2** (two months of above-normal thumb-drive copying) is hardest: median rank 202. The copying is
  spread out and resembles the routine USB use of other employees.
* **Scenario 3** (keylogger and mass email over two days) has the clearest incident days (day-level ROC AUC 0.97),
  but at user level the same users have other busy days that compete with them.

## 5. What changed after evaluation, and why it mattered

The first version of the risk engine was measured against the labels before the final version was settled:

| | First version | Final version |
| --- | ---: | ---: |
| User ranking ROC AUC | 0.71 | **0.89** |
| Insiders in top 50 | 7 | **19** |
| Insiders rated Low | 29 | **7** |
| Scenario 1 median rank | 462 | **54** |

Two design flaws explain the difference. The user score averaged about 350 days, which buried short incidents.
The final score switched to the last 30 days whenever a user was active then, which hid older incidents. The
anomaly severity used a percentile rank, which gave every ordinary day 50 severity points. Both changes follow
from how the scenarios work (incidents are short and rare) rather than from tuning against the labels. The
comparison of alternative aggregations in the evaluation report shows that the conclusion does not depend on a
fine choice.

## 6. Limitations

* **Missing web logs.** Scenario 1's upload to wikileaks.org is in `http.csv`, which was not used.
* **Day-level precision is low.** About 1 in 70 flagged days is an incident day. The system is meant for ranking
  people for review, not for automatic alerts.
* **Retrospective baselines.** The personal baseline includes later days, so a live deployment would need
  time-aware baselines.
* **One synthetic dataset.** Weights and thresholds are design choices that were not tuned or validated on independent data.
* **Overlapping evidence.** The same behaviour can raise several components at once, so they are not independent.

## 7. Future work

1. Add web-browsing features (job sites, cloud storage, leak sites) to cover Scenarios 1 and 2 directly.
2. Use time-aware (expanding-window) personal baselines.
3. Add role-aware baselines from LDAP data, so administrators are compared with administrators.
4. Detect sustained shifts (for example a week-over-week rise in USB copying) for long, slow incidents like Scenario 2.
5. Validate the weights on other CERT releases (r5.2, r6.2) instead of r4.2 alone.

## 8. Responsible use

Scores are indicators for human review, not evidence or probabilities. Each score in the dashboard is broken
down into its components and the specific behaviours behind it, so an analyst can check the reasoning before
acting.
