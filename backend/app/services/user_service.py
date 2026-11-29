import re
from datetime import date

import pandas as pd

from app.core.config import BEHAVIOR_FEATURES, FEATURE_GROUPS, FEATURE_LABELS
from app.services import data_service
from app.services.common import NotFoundError, clean, level_distribution, records, resolve_period

USER_ID_PATTERN = re.compile(r"^[A-Z]{3}\d{4}$")

TIMELINE_COLUMNS = {
    "date": "date",
    "daily_risk_score": "risk_score",
    "risk_level": "risk_level",
    "is_anomaly": "is_anomaly",
    "anomaly_score": "anomaly_score",
    "cluster_id": "cluster_id",
    "anomaly_severity_score": "anomaly_component",
    "behavior_deviation_score": "behavior_component",
    "association_evidence_component": "association_component",
    "assoc_top_pattern": "top_pattern",
}

EVIDENCE_PATTERN = re.compile(
    r"(?P<feature>[a-z_]+) \(observed: (?P<observed>[-\d.]+), deviation: (?P<deviation>[-\d.]+)\)"
)


def _user_days(user_id: str) -> pd.DataFrame:
    days = data_service.user_days()
    frame = days[days["user_id"] == user_id]
    if frame.empty:
        raise NotFoundError(f"User {user_id} was not found.")
    return frame


def _user_row(user_id: str) -> pd.Series:
    users = data_service.users()
    match = users[users["user_id"] == user_id]
    if match.empty:
        raise NotFoundError(f"User {user_id} was not found.")
    return match.iloc[0]


def _weights() -> dict[str, float]:
    weights = data_service.risk_config()["daily_score_weights"]
    return {
        "anomaly": weights["anomaly_severity"],
        "behavior": weights["behavioral_deviation"],
        "association": weights["association_evidence"],
    }


def user_profile(user_id: str) -> dict:
    row = _user_row(user_id)
    days = _user_days(user_id)
    weights = _weights()

    components = {
        "anomaly": float(days["anomaly_severity_score"].mean()),
        "behavior": float(days["behavior_deviation_score"].mean()),
        "association": float(days["association_evidence_component"].mean()),
    }

    user_means = days[BEHAVIOR_FEATURES].mean()
    population_means = data_service.population_means()
    behavior = [
        {
            "feature": feature,
            "label": FEATURE_LABELS[feature],
            "group": next(group for group, members in FEATURE_GROUPS.items() if feature in members),
            "user_mean": float(user_means[feature]),
            "population_mean": float(population_means[feature]),
        }
        for feature in BEHAVIOR_FEATURES
    ]

    clusters = days["cluster_id"].value_counts()
    return {
        "user_id": user_id,
        "risk_score": clean(row["user_risk_score"]),
        "risk_level": str(row["user_risk_level"]),
        "peak_date": clean(row["peak_date"]),
        "cluster_id": clean(row["cluster_id"]),
        "last_assessment": clean(row["last_assessment"]),
        "first_seen": clean(row["first_seen"]),
        "observed_days": clean(row["observed_days"]),
        "kpis": {
            "average_risk": clean(row["average_daily_risk"]),
            "maximum_risk": clean(row["maximum_daily_risk"]),
            "recent_risk": clean(row["recent_user_risk_score"]),
            "historical_risk": clean(row["historical_user_risk_score"]),
            "anomaly_days": clean(row["anomaly_days"]),
            "high_risk_days": clean(row["high_risk_days"]),
            "critical_risk_days": clean(row["critical_risk_days"]),
            "pattern_days": clean(row["pattern_days"]),
        },
        "historical_vs_recent": {
            "historical_score": clean(row["historical_user_risk_score"]),
            "recent_score": clean(row["recent_user_risk_score"]),
            "historical_average_daily": clean(row["historical_average_daily_score"]),
            "recent_average_daily": clean(row["recent_average_daily_score"]),
            "recent_window_start": data_service.risk_config()["recent_window_start"],
            "recent_window_end": data_service.risk_config()["recent_window_end"],
        },
        "components": [
            {
                "component": name,
                "weight": weights[name],
                "average_score": components[name],
                "weighted_contribution": components[name] * weights[name],
            }
            for name in ("anomaly", "behavior", "association")
        ],
        "behavior": behavior,
        "level_distribution": level_distribution(days["risk_level"]),
        "cluster_distribution": [
            {"cluster_id": int(cluster), "days": int(count)} for cluster, count in clusters.items()
        ],
    }


def user_timeline(user_id: str, start: date | None, end: date | None) -> dict:
    _user_row(user_id)
    start_ts, end_ts = resolve_period(start, end)
    days = _user_days(user_id)
    days = days[days["date"].between(start_ts, end_ts)]
    return {"user_id": user_id, "items": records(days, TIMELINE_COLUMNS)}


def _parse_evidence(text) -> list[dict]:
    if not isinstance(text, str):
        return []
    items = []
    for match in EVIDENCE_PATTERN.finditer(text):
        feature = match["feature"]
        items.append(
            {
                "feature": feature,
                "label": FEATURE_LABELS.get(feature, feature),
                "observed": float(match["observed"]),
                "deviation": float(match["deviation"]),
            }
        )
    return items


def user_evidence(user_id: str, day: date) -> dict:
    days = _user_days(user_id)
    match = days[days["date"] == pd.Timestamp(day)]
    if match.empty:
        raise NotFoundError(f"No activity recorded for {user_id} on {day.isoformat()}.")
    row = match.iloc[0]
    weights = _weights()
    baseline = days[BEHAVIOR_FEATURES].mean()

    rule = None
    if row["assoc_top_rule_id"]:
        rules = data_service.rules()
        rule_match = rules[rules["rule_id"] == row["assoc_top_rule_id"]]
        if not rule_match.empty:
            rule = records(
                rule_match,
                [
                    "rule_id",
                    "antecedent",
                    "consequent",
                    "itemset",
                    "support",
                    "confidence",
                    "lift",
                    "theme",
                    "strength",
                ],
            )[0]

    scores = {
        "anomaly": float(row["anomaly_severity_score"]),
        "behavior": float(row["behavior_deviation_score"]),
        "association": float(row["association_evidence_component"]),
    }
    return {
        "user_id": user_id,
        "date": row["date"].date(),
        "risk_score": float(row["daily_risk_score"]),
        "risk_level": str(row["risk_level"]),
        "is_anomaly": bool(row["is_anomaly"]),
        "anomaly_score": float(row["anomaly_score"]),
        "cluster_id": int(row["cluster_id"]),
        "components": [
            {
                "component": name,
                "weight": weights[name],
                "score": scores[name],
                "weighted_contribution": scores[name] * weights[name],
            }
            for name in ("anomaly", "behavior", "association")
        ],
        "deviation": {
            "personal": float(row["personal_deviation_score"]),
            "global": float(row["global_deviation_score"]),
            "combined": float(row["behavior_deviation_score"]),
        },
        "top_deviations": _parse_evidence(row["top_behavioral_evidence"]),
        "features": [
            {
                "feature": feature,
                "label": FEATURE_LABELS[feature],
                "observed": float(row[feature]),
                "user_baseline": float(baseline[feature]),
            }
            for feature in BEHAVIOR_FEATURES
        ],
        "association": {
            "active_risk_items": int(row["assoc_active_risk_items"]),
            "pattern_count": int(row["assoc_pattern_count"]),
            "max_lift": float(row["assoc_max_lift"]),
            "evidence_score": float(row["assoc_evidence_score"]),
            "top_pattern": row["assoc_top_pattern"],
            "rule": rule,
            "user_flag_rate": clean(row["assoc_user_flag_rate"]),
        },
    }


def is_valid_user_id(user_id: str) -> bool:
    return bool(USER_ID_PATTERN.match(user_id))
