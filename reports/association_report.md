# Association Rule Mining Report

**Data:** CERT r4.2 User-Day features, 330,452 user-days, 1,000 users, 2010-01-02 to 2011-05-17.

**Method:** Apriori (mlxtend) on yes/no behavioural items. The analysis is documented in `notebooks/07_association_rules.ipynb`; the output files are described in `results/association/README.md`.

> Rules describe co-occurrence, not causation or intent. The evidence score is an indicator for review, not a probability.

## 1. Data checks

No duplicate `(user, date_only)`, no missing values, no negative counts, and no label-like columns (no leakage). Observations that affect interpretation:

- `unique_files_copied` is identical to `file_copy_count`, so only one is used. `logoff_count` and `usb_disconnect_count` mirror login/connect counts and are not used.
- File copies (13.9% of days) happen only on days with a USB connection (16.9% of days).
- 184 days have `login_count = 0` and 1,298 days have different USB connect/disconnect counts (sessions crossing midnight, likely).

## 2. From numbers to items

19 items were defined: 12 "presence" items (feature > 0) and 7 "high" items. `EMAIL_EXTERNAL` was dropped (true on 84.8% of days, no information), so 18 items were mined.

**Threshold of the "high" items (rarity rule).** The threshold is computed on the non-zero (active) days of **all users together**, so "high" means high compared with other users, not compared with the user's own habits. Start at the 90th percentile; if the item is then true on more than 10% of all days, "high" is just normal for that feature (e.g. 2 logons a day = 32% of days), so the percentile is raised (95th, 97th, 99th) until the item is rare (10% or less).

| item                | threshold                   | percentile used | support |
| ------------------- | --------------------------- | --------------- | ------- |
| HIGH_LOGIN_COUNT    | login_count >= 3            | 95              | 5.25%   |
| HIGH_USB_COUNT      | usb_connect_count >= 9      | 90              | 2.45%   |
| HIGH_FILE_COPY      | file_copy_count >= 25       | 90              | 1.72%   |
| HIGH_EXTERNAL_EMAIL | external_email_count >= 11  | 95              | 5.46%   |
| HIGH_ATTACHMENTS    | total_attachments >= 11     | 90              | 7.42%   |
| HIGH_EMAIL_COUNT    | email_count >= 16           | 97              | 3.70%   |
| HIGH_EMAIL_SIZE     | total_email_size >= 449,514 | 90              | 9.90%   |

**Risk vs context items.** Risk items are a project-defined list (after-hours / weekend activity, USB use, file copying, external email, many attachments). Volume-only items (many logons, many emails, large email size, "has an attachment") are context. The list only decides which rules can become evidence for the score.

## 3. Parameters and why

| parameter               | value                                                           | reason                                                   |
| ----------------------- | --------------------------------------------------------------- | -------------------------------------------------------- |
| min support             | 0.5% (~1,650 user-days)                                         | risky combinations are rare                              |
| max itemset length      | 4                                                               | longer ones are hard to explain                          |
| rules filter            | confidence >= 0.5, lift >= 1.2                                  | lift > 1 = more than chance                              |
| top rules for dashboard | 4 strongest distinct rules by lift                              | keeps the strongest rules without repeats                |
| MAX_PER_THEME           | 4                                                               | same as TOP_N; no theme diversity restriction is applied |
| evidence patterns       | support <= 10%, lift >= 3, risk items only, not near-structural | rare and clearly non-random                              |

## 4. Results

- 409 frequent itemsets (18 / 87 / 164 / 140 of size 1 / 2 / 3 / 4) and 1,517 rules.
- **Funnel** (`association_rules_funnel.csv`): 1,517 rules -> 1,067 filtered (confidence >= 0.5, lift >= 1.2) -> 307 without structural pairs -> 46 risk-item rules only -> 29 one rule per itemset -> **12 distinct rules** (a rule is dropped if a simpler rule already has almost the same confidence) -> **top 4**. Before removing redundancy, the top 12 rules were one idea (after-hours file copy -> after-hours USB use) repeated with extra items.
- The 12 distinct rules have two themes: USB / files (7 rules, lift 1.4-30) and Email (5 rules, lift 1.2-1.9). The top 4 are the 4 strongest distinct rules by lift. All four are about USB use and file copying, which is the strongest signal in this data. The Email-theme rules (all Weak, lift below 2) stay in `association_rules_distinct.csv`. Each rule has a `strength` label (Strong >= 5, Moderate >= 2, Weak < 2).

| rule                                | support | confidence | lift | theme       | strength |
| ----------------------------------- | ------- | ---------- | ---- | ----------- | -------- |
| FILE_AFTER_HOURS => USB_AFTER_HOURS | 0.021   | 0.913      | 30.2 | USB / files | Strong   |
| USB_AFTER_HOURS => FILE_COPY        | 0.026   | 0.867      | 6.2  | USB / files | Strong   |
| HIGH_USB_COUNT => FILE_COPY         | 0.021   | 0.846      | 6.1  | USB / files | Strong   |
| USB_WEEKEND => FILE_COPY            | 0.006   | 0.825      | 5.9  | USB / files | Strong   |

Rules 2 to 4 share the same consequent (`FILE_COPY`) but have different conditions (USB after hours / many USB connections / USB on a weekend), so each is a separate rule.

The current notebook selects the 4 strongest distinct rules overall. It does not enforce a two-rules-per-theme limit, so the final table contains the strongest associations regardless of theme.

- **Evidence:** 19 scoring patterns (lift 5.9-37.2) flag 14,228 user-days (4.3%) from 240 users. `assoc_evidence_score` is 0 on the other 95.7% of days; on flagged days its median is 0.84 and its minimum is 0.49.

## 5. Validation

The notebook (section 8) checks that the evidence file has the same rows, keys and order as the input, that scores are between 0 and 1, that thresholds are respected, and that the support / confidence / lift of 3 randomly selected rules recomputed from the original yes/no table match the values generated by mlxtend.

## 6. Design choices that were checked

**Structural / near-structural filter.** It removes 760 of the 1,067 filtered rules (189 itemsets). For 166 of these itemsets the same information is still present in a smaller, non-structural itemset (or the rule only restates an implied item). The other 23 itemsets (17 distinct smaller ones) passed the 0.5 filter only because of the implied item: without it their best confidence is 0.30 or less, so no useful rule was lost. The 0.95 threshold is still a choice: with exact-only filtering (100%) the top 4 changes completely (0 of 4 stay; they become weekend rules such as `FILE_COPY + LOGIN_WEEKEND => USB_WEEKEND`, which basically say "a weekend file copy is a weekend USB use"). The strongest rule itself (`FILE_AFTER_HOURS => USB_AFTER_HOURS`, confidence 0.913) is close to this boundary: with a 0.90 threshold it would be treated as "the same event described twice" and removed. The evidence file barely changes (14,228 -> 14,643 flagged days, same 240 users).

**One direction per itemset.** Lift is the same in both directions, so each itemset keeps the direction with the higher confidence (checked on the distinct and top tables, e.g. `FILE_AFTER_HOURS => USB_AFTER_HOURS` 0.913 vs the opposite direction 0.685). This is a statistical choice, not a causal statement.

**Sensitivity to the parameters** (each row changes one parameter, everything else as in the base run):

| change                               | scoring patterns | flagged user-days | flagged users | top-4 rules kept |
| ------------------------------------ | ---------------- | ----------------- | ------------- | ---------------- |
| base                                 | 19               | 14,228            | 240           | 4 / 4            |
| structural filter: exact (100%) only | 24               | 14,643            | 240           | 0 / 4            |
| structural filter: 90%               | 14               | 14,228            | 240           | 3 / 4            |
| evidence min lift 2                  | 22               | 14,643            | 240           | 4 / 4            |
| evidence min lift 5                  | 19               | 14,228            | 240           | 4 / 4            |
| min support 0.3%                     | 33               | 15,193            | 244           | 2 / 4            |
| min support 1%                       | 7                | 12,760            | 225           | 3 / 4            |

The strongest rule (`FILE_AFTER_HOURS => USB_AFTER_HOURS`) stays in the top 4 when only the support or the evidence thresholds change; it depends on the structural threshold (see above). The number of flagged days moves by about -10% / +7% for the support changes, and the evidence thresholds only change the number of patterns. Rules 3 and 4 of the top 4 are the ones that change most often.

**Evidence score.** It uses only the strongest matched pattern. In the current evidence file, the score and the number of matched patterns have a very high Spearman correlation (ρ = 0.99994). Stronger patterns often contain weaker ones, so the pattern count is not a count of independent behaviours. 58% of flagged days belong to users flagged on more than half of their days (31 users): habitual behaviour. The score should therefore be combined with a per-user baseline (the anomaly score) and with `assoc_user_flag_rate`; it is not suitable as a stand-alone ranking of suspicious users.

**Empty pattern list.** If no pattern passes the thresholds, every score is 0 and the notebook still runs (tested with the lift threshold set to 1000).

## 7. Limitations

- **Habitual behaviour:** patterns are learned on all users together. A user who copies files to USB daily is flagged daily (31 users have more than 50% of their days flagged).
- **High lift is partly rarity:** very rare items give very high lift even from few user-days.
- **No ground truth was used.** The insider list (`insiders_clean.csv`) was not part of the input, so precision / recall are not reported; if it is used, use it only for evaluation, never as a mining feature.
- Thresholds (percentiles, support, lift, redundancy margin) are project choices; changing them changes the results (see the sensitivity table).
- Single risk items never produce evidence; the score reflects combinations only.
