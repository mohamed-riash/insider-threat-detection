# Methodology

This document describes how the system turns the CERT r4.2 logs into a risk score for every user and every day,
and why each step was designed the way it is. Every parameter named here lives in
[`src/insider_threat/config.py`](../src/insider_threat/config.py).

## 1. Data

| Log | Events | Users | Used for |
| --- | ---: | ---: | --- |
| `logon.csv` | 854,859 | 1,000 | Logon / logoff counts, after-hours and weekend logons |
| `device.csv` | 405,380 | 265 | Removable-device (USB) connections |
| `file.csv` | 445,581 | 264 | Files copied to removable media |
| `email.csv` | 2,629,979 | 1,000 | Sent email volume, attachments, external recipients |
| `insiders.csv` | 70 insiders (r4.2) | | **Evaluation only** |

The data covers 2 January 2010 to 17 May 2011. `http.csv` (web browsing), LDAP role data and psychometric scores
are part of the full r4.2 release but are **not** used by this project. This matters for Scenario 1, whose key
step is an upload to wikileaks.org (see section 8).

Cleaning (`python -m insider_threat run --stage clean`, documented in [cleaning_report.md](cleaning_report.md))
keeps the raw files unchanged, standardises timestamps to ISO 8601, removes exact duplicates, and records every
change in [data_quality_issues.csv](data_quality_issues.csv).

## 2. User-day features

The unit of analysis is one **user-day**: one row per user per calendar day with any activity
(330,452 rows, 1,000 users). Eighteen counts are aggregated from the events
([feature_dictionary.csv](feature_dictionary.csv)):

* **Logon:** logons, logoffs, after-hours logons, weekend logons
* **USB:** connects, disconnects, after-hours connects, weekend connects
* **File:** files copied, after-hours copies, weekend copies, unique file names
* **Email:** emails sent, total size, attachments, emails with an external recipient, after-hours emails, weekend emails

Working hours are 08:00-18:00 and weekends are Saturday and Sunday. A message is external when any To/Cc/Bcc
address has a domain other than `dtaa.com`. `usb_disconnect_count` mirrors `usb_connect_count`, and
`unique_files_copied` equals `file_copy_count` on almost every day, so the distance-based models
(K-Means, behavioural deviation) leave both copies out and use 16 features.

## 3. Clustering (K-Means)

The 16 features are standardised and clustered with K-Means (`n_init=10`, `random_state=42`). K from 2 to 12 was
compared on inertia (elbow) and silhouette score on a fixed sample of 3,000 user-days. **K = 8** has the highest
silhouette (0.330), which indicates moderate separation. Clusters describe *kinds of days* (for example "heavy
USB and file copying" or "weekend email"). They are context for the analyst and are not part of the risk
score.

## 4. Anomaly detection (Isolation Forest)

Isolation Forest (100 trees, `random_state=42`) is fitted on 17 features (all except `unique_files_copied`).
`contamination = 0.01` labels the 1% most isolated user-days (3,305) as anomalies. The continuous
`anomaly_score` (scikit-learn's `decision_function`, lower = more unusual) is what feeds the risk score.

## 5. Association rules (Apriori)

Each user-day becomes a transaction of 19 yes/no items: presence items (for example `USB_USED`,
`EMAIL_AFTER_HOURS`) and "high" items, where the threshold is the lowest of the 90th/95th/97th/99th
percentiles of active days that keeps the item on at most 10% of days. `EMAIL_EXTERNAL` (85% of days) is dropped
as uninformative. Apriori (min support 0.5%, max 4 items) produces 1,517 rules. A documented funnel
(filtered, then non-structural, then risk items only, then one rule per itemset, then non-redundant) leaves
**12 distinct rules**, and the 4 with the highest lift are reported.

For scoring, 19 **patterns** are kept: rare (support ≤ 10%), strong (lift ≥ 3), risk items only, and not
structural (for example `FILE_COPY` always implies `USB_USED`). A day's evidence score is
`log2(best matched lift) / log2(highest pattern lift)`, between 0 and 1.

## 6. Behavioural deviation

For each of the 16 features, a day is compared with two baselines using a **robust z-score**:
`(value - median) / (1.4826 x MAD)`, with an IQR fallback when MAD is 0. Only increases count, and z is capped at 6
and scaled to 0-100.

* **Personal:** the user's own median and MAD.
* **Global:** the median and MAD over all user-days.

Feature scores are averaged within the four behaviour groups first, so the six email features do not outweigh
the three USB ones. The groups are then averaged, and the two baselines are combined 60% personal and 40% global.
The personal baseline uses the user's full history, which suits a retrospective investigation; a live system
would use only earlier days.

## 7. Hybrid risk score

### Daily score (0-100)

| Component | Weight | Scale |
| --- | ---: | --- |
| Anomaly severity | 0.40 | Isolation Forest score mapped linearly to 0-100 across the dataset (0 = most normal day) |
| Behavioural deviation | 0.35 | Section 6 |
| Association evidence | 0.25 | Section 5, x100 |

Levels: Low < 25 ≤ Moderate < 50 ≤ High < 75 ≤ Critical.

### User score

**The user score is the user's peak daily score** over the whole period, and the user's level is that day's level. The
dashboard shows the day (`peak_date`) so the review starts from concrete evidence. Each day also lists up to three
features that rose furthest above baseline (`risk_contributing_factors.csv`).

### Changes made after evaluation (November 2026)

The first version of the risk engine was evaluated against the known insiders (section 8) and two choices were
changed:

1. **Anomaly severity** used the percentile rank of the Isolation Forest score. A rank is uniform by
   construction, so the median day received 50 severity points (20 points of daily risk) for being ordinary. The
   linear scale keeps distances: most days sit close together and only clear outliers score high. The incident-day
   ROC AUC is unchanged (0.79), and the number of High/Critical days falls from 14,204 to 5,474.
2. **User score** was `0.5 x average + 0.3 x 90th percentile + 0.2 x share of High/Critical days`, and was replaced by
   the same formula over the last 30 days whenever the user was active then. Averages over about 350 days bury
   incidents that last 1-11 days, and the 30-day override hid anything older. The peak day raised the user-level
   ROC AUC from 0.71 to 0.89.

A third change was tried and reverted. Dropping `usb_disconnect_count` from Isolation Forest (it mirrors
`usb_connect_count`) lowered the incident-day ROC AUC from 0.79 to 0.75, so notebook 06's original feature set was
kept.

## 8. Evaluation

The insider labels are never used for training. They measure how well the scores **rank** users and days; see
[evaluation_report.md](evaluation_report.md) for the results and `notebooks/12_evaluation.ipynb` for the
analysis.

## 9. Responsible use

* Scores are heuristic indicators, not probabilities. A high score is a reason to look at the evidence, never
  proof of intent.
* The data is synthetic. The weights and thresholds are design choices, and the evaluation uses one labelled dataset.
* The same behaviour can feed more than one component (for example after-hours USB use raises deviation, can
  isolate a day, and can match a pattern), so components are not independent votes.
