from datetime import date

import pandas as pd

from app.services import data_service
from app.services.common import NotFoundError, days_in_period, paginate, records

RULE_COLUMNS = [
    "rule_id",
    "antecedent",
    "consequent",
    "itemset",
    "itemset_size",
    "antecedent_support",
    "consequent_support",
    "support",
    "confidence",
    "lift",
    "leverage",
    "conviction",
    "is_structural",
    "is_near_structural",
    "is_risk_rule",
    "theme",
    "strength",
    "is_filtered",
    "is_distinct",
    "is_top",
    "is_scoring_pattern",
]

RULE_SETS = {
    "all": None,
    "filtered": "is_filtered",
    "distinct": "is_distinct",
    "top": "is_top",
    "scoring": "is_scoring_pattern",
}

RULE_SORT_COLUMNS = ("lift", "support", "confidence", "leverage", "itemset_size")

EVIDENCE_COLUMNS = {
    "user_id": "user_id",
    "date": "date",
    "daily_risk_score": "risk_score",
    "risk_level": "risk_level",
    "is_anomaly": "is_anomaly",
    "assoc_pattern_count": "pattern_count",
    "assoc_active_risk_items": "active_risk_items",
    "assoc_evidence_score": "evidence_score",
    "assoc_user_flag_rate": "user_flag_rate",
}


def association_summary(start: date | None, end: date | None) -> dict:
    rules = data_service.rules()
    itemsets = data_service.frequent_itemsets()
    period, period_info = days_in_period(start, end)
    flagged = period[period["assoc_pattern_flag"] == 1]

    pattern_days = (
        flagged.groupby("assoc_top_rule_id")
        .agg(days=("user_id", "size"), users=("user_id", "nunique"))
        .reset_index()
        .rename(columns={"assoc_top_rule_id": "rule_id"})
    )
    pattern_days = pattern_days.merge(rules[["rule_id", "itemset", "lift"]], on="rule_id", how="left")
    pattern_days = pattern_days.sort_values("days", ascending=False)

    single_items = itemsets[itemsets["size"] == 1].sort_values("support", ascending=False)

    return {
        "period": period_info,
        "counts": {
            "all_rules": len(rules),
            "filtered_rules": int(rules["is_filtered"].sum()),
            "distinct_rules": int(rules["is_distinct"].sum()),
            "top_rules": int(rules["is_top"].sum()),
            "scoring_patterns": int(rules["is_scoring_pattern"].sum()),
            "frequent_itemsets": len(itemsets),
        },
        "evidence": {
            "user_days": len(period),
            "pattern_days": len(flagged),
            "pattern_rate_percent": len(flagged) / len(period) * 100 if len(period) else 0.0,
            "users_with_pattern": int(flagged["user_id"].nunique()),
        },
        "funnel": [
            {"step": row.step, "rules": int(row.n_rules), "removed": int(row.removed_in_this_step)}
            for row in data_service.rules_funnel().itertuples(index=False)
        ],
        "top_rules": records(rules[rules["is_top"]].sort_values("lift", ascending=False), RULE_COLUMNS),
        "themes": [
            {"theme": theme, "rules": int(count)} for theme, count in rules["theme"].value_counts().items()
        ],
        "strengths": [
            {"strength": strength, "rules": int(rules["strength"].eq(strength).sum())}
            for strength in ("Strong", "Moderate", "Weak")
        ],
        "item_support": records(single_items, ["itemset", "support", "n_user_days"]),
        "pattern_days": records(pattern_days, ["rule_id", "itemset", "lift", "days", "users"]),
    }


def filter_rules(
    rule_set: str = "filtered",
    min_support: float = 0.0,
    min_confidence: float = 0.0,
    min_lift: float = 0.0,
    themes: list[str] | None = None,
    strengths: list[str] | None = None,
    search: str | None = None,
    exclude_structural: bool = False,
    sort_by: str = "lift",
    sort_dir: str = "desc",
) -> pd.DataFrame:
    frame = data_service.rules()
    flag = RULE_SETS[rule_set]
    if flag:
        frame = frame[frame[flag]]
    frame = frame[
        (frame["support"] >= min_support) & (frame["confidence"] >= min_confidence) & (frame["lift"] >= min_lift)
    ]
    if themes:
        frame = frame[frame["theme"].isin(themes)]
    if strengths:
        frame = frame[frame["strength"].isin(strengths)]
    if search:
        frame = frame[frame["itemset"].str.contains(search.strip().upper(), regex=False)]
    if exclude_structural:
        frame = frame[~frame["is_near_structural"]]
    return frame.sort_values([sort_by, "rule_id"], ascending=[sort_dir == "asc", True], kind="stable")


def list_rules(page: int, page_size: int, **filters) -> dict:
    frame = filter_rules(**filters)
    page_frame, pagination = paginate(frame, page, page_size)
    return {"items": records(page_frame, RULE_COLUMNS), "pagination": pagination}


def rule_detail(rule_id: str, start: date | None, end: date | None, page: int, page_size: int) -> dict:
    rules = data_service.rules()
    match = rules[rules["rule_id"] == rule_id]
    if match.empty:
        raise NotFoundError(f"Rule {rule_id} was not found.")
    rule = records(match, RULE_COLUMNS)[0]

    period, period_info = days_in_period(start, end)
    evidence = period[period["assoc_top_rule_id"] == rule_id].sort_values(
        ["daily_risk_score", "date"], ascending=[False, False]
    )
    page_frame, pagination = paginate(evidence, page, page_size)
    return {
        "rule": rule,
        "period": period_info,
        "evidence_available": bool(rule["is_scoring_pattern"]),
        "matching_days": len(evidence),
        "matching_users": int(evidence["user_id"].nunique()),
        "average_risk": float(evidence["daily_risk_score"].mean()) if len(evidence) else None,
        "evidence": records(page_frame, EVIDENCE_COLUMNS),
        "pagination": pagination,
    }


def list_itemsets(page: int, page_size: int, size: int | None, search: str | None) -> dict:
    frame = data_service.frequent_itemsets()
    if size:
        frame = frame[frame["size"] == size]
    if search:
        frame = frame[frame["itemset"].str.contains(search.strip().upper(), regex=False)]
    frame = frame.sort_values(["support", "itemset"], ascending=[False, True])
    page_frame, pagination = paginate(frame, page, page_size)
    return {"items": records(page_frame, ["itemset", "size", "support", "n_user_days"]), "pagination": pagination}
