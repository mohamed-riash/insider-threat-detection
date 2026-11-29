# Association Results - Dashboard Integration

Everything in this folder is produced by `python -m insider_threat run --stage association` (the code in  
`src/insider_threat/models/association.py`, developed in `notebooks/07_association_rules.ipynb`) from  
`data/features/user_daily_features.csv` (330,452 user-days, 1,000 users).

> Rules are **co-occurrence patterns**, not proof of causation or malicious intent. The evidence score is **not a probability**; use it as one indicator for human review.

## Files used by the dashboard / risk score

| file                                | what it is                                                                                                                       |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `association_rules_top.csv`         | **THE table for the dashboard: the 4 strongest distinct rules**, best lift first. Show it as is. Includes `theme` and `strength` |
| `association_user_day_evidence.csv` | one row per user-day, to join into the risk score and the User Analysis page (see below)                                         |

## The rule tables, from the largest to the smallest (the funnel)

| file                             | rules | what was removed                                                                                                        |
| -------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------- |
| `association_rules_all.csv`      | 1,517 | all rules with confidence >= 0.30                                                                                       |
| `association_rules_filtered.csv` | 1,067 | confidence < 0.5 or lift < 1.2                                                                                          |
| `association_rules_distinct.csv` | 12    | structural pairs, non-risk rules, the second direction of the same itemset, redundant rules. Has `theme` and `strength` |
| `association_rules_top.csv`      | 4     | keeps the 4 strongest                                                                                                   |
| `association_rules_funnel.csv`   | -     | the numbers above, step by step: 1,517 -> 1,067 -> 307 -> 46 -> 29 -> 12 -> 4                                           |

Other files: `frequent_itemsets.csv` (409 itemsets: `itemset, size, support, n_user_days`), `scoring_patterns.csv` (the 19 patterns behind the evidence score), `high_item_thresholds.csv` (the cut-off chosen for every "high" item), `figures_notebook/` (3 charts).

### Rule columns

`rule_id, antecedent, consequent, itemset, itemset_size, antecedent_support, consequent_support, support, confidence, lift, leverage, conviction, is_structural, is_near_structural, is_risk_rule` (+ `theme`, `strength` in the distinct and top files)

- `support` = share of user-days containing the whole rule; `confidence` = P(consequent | antecedent); `lift` = confidence / consequent_support (1 = independent).
- `conviction` is empty when confidence = 1 (it would be infinite).
- `is_structural` = the itemset contains a pair where A always implies B in this data (e.g. `FILE_COPY => USB_USED`); `is_near_structural` = same at >= 95%. They restate how the data was produced, so they are flagged and left out of the distinct / top tables and of the evidence score.
- `is_risk_rule` = every item of the rule is a risk-type item.
- `theme`: `USB / files` if the rule has any USB or file item, otherwise `Email`. `strength` (from the lift): `Strong` >= 5, `Moderate` >= 2, `Weak` < 2. **Show the strength next to each rule.** All 4 rules in the top table are `Strong` and about USB / files. The Email-theme rules (all `Weak`, lift 1.2-1.9) are in `association_rules_distinct.csv`; their lift cannot be much higher because after-hours login is present on 47% of all days.

## `association_user_day_evidence.csv`

One row per user-day. **Same rows, same order, same keys as the input** (no duplicates, no nulls), so it joins 1:1 on `["user", "date_only"]`.

| column                    | type             | meaning                                                                                                                                                          |
| ------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `user`                    | str              | user id (join key)                                                                                                                                               |
| `date_only`               | str `YYYY-MM-DD` | date (join key, same format as the input)                                                                                                                        |
| `assoc_active_risk_items` | int              | number of risk-type items present that day (context)                                                                                                             |
| `assoc_pattern_count`     | int              | number of scoring patterns fully present. Patterns overlap (a 4-item pattern contains smaller ones), so read it as "how much", not "how many independent things" |
| `assoc_max_lift`          | float            | lift of the strongest matched pattern, `0` if none                                                                                                               |
| `assoc_top_pattern`       | str              | items of that pattern joined by `+`, empty if none                                                                                                               |
| `assoc_top_rule_id`       | str              | its `rule_id` in `association_rules_all.csv`, empty if none                                                                                                      |
| `assoc_evidence_score`    | float 0-1        | `log2(max matched lift) / log2(strongest lift among all patterns)`; `0` if no pattern matched                                                                    |
| `assoc_pattern_flag`      | 0/1              | 1 if at least one pattern matched                                                                                                                                |
| `assoc_user_flag_rate`    | float 0-1        | share of this user's days with `assoc_pattern_flag = 1` (high = habitual behaviour, low = this behaviour is less frequent for that user)                         |

```python
import pandas as pd

feat = pd.read_csv("data/features/user_daily_features.csv")
assoc = pd.read_csv("results/association/association_user_day_evidence.csv")

merged = feat.merge(
    assoc,
    on=["user", "date_only"],
    how="left",
    validate="one_to_one"
)
```

Suggested use: `assoc_evidence_score` as ONE component of the risk score, with a documented weight, combined with the anomaly score and `assoc_user_flag_rate`. A score of 0 does **not** mean "safe": a day with a single risk item can never match (patterns need 2+ items). `rule_id` values belong to this run: always use the files from the same delivery together.
