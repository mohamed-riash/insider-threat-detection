import io
import logging
from datetime import date, datetime, timezone

import pandas as pd

from app.services import anomaly_service, association_service, clustering_service, data_service, risk_service
from app.services.common import ALERT_COLUMNS, USER_ROW_COLUMNS, days_in_period, records

logger = logging.getLogger("itd.export")

DAILY_EXPORT_COLUMNS = {
    "user_id": "user_id",
    "date": "date",
    "daily_risk_score": "risk_score",
    "risk_level": "risk_level",
    "is_anomaly": "is_anomaly",
    "anomaly_score": "anomaly_score",
    "anomaly_severity_score": "anomaly_component",
    "behavior_deviation_score": "behavior_component",
    "association_evidence_component": "association_component",
    "cluster_id": "cluster_id",
    "assoc_top_pattern": "top_pattern",
    "assoc_top_rule_id": "top_rule_id",
}

CLUSTER_EXPORT_COLUMNS = [
    "cluster_id",
    "user_days",
    "users",
    "share_percent",
    "average_risk",
    "anomaly_days",
    "anomaly_rate_percent",
    "high_critical_days",
    "average_behavior_deviation",
    "description",
]


def report_summary(start: date | None, end: date | None) -> dict:
    risk = risk_service.risk_summary(start, end)
    anomalies = anomaly_service.anomaly_summary(start, end, top_users_limit=10)
    association = association_service.association_summary(start, end)
    clusters = clustering_service.clusters_overview()
    period, _ = days_in_period(start, end)

    flagged_days = period[period["risk_level"].isin(["High", "Critical"])].sort_values(
        "daily_risk_score", ascending=False
    )
    top_users = data_service.users().sort_values("user_risk_score", ascending=False).head(15)

    return {
        "generated_at": datetime.now(timezone.utc),
        "period": risk["period"],
        "risk": {
            "kpis": risk["kpis"],
            "user_distribution": risk["user_distribution"],
            "day_distribution": risk["day_distribution"],
            "thresholds": risk["thresholds"],
        },
        "top_users": records(top_users, USER_ROW_COLUMNS),
        "top_days": records(flagged_days.head(15), ALERT_COLUMNS),
        "anomalies": {"kpis": anomalies["kpis"], "top_users": anomalies["top_users"]},
        "clusters": [
            {key: row[key] for key in CLUSTER_EXPORT_COLUMNS} for row in clusters["clusters"]
        ],
        "clustering_evaluation": clusters["evaluation"],
        "association": {
            "counts": association["counts"],
            "evidence": association["evidence"],
            "top_rules": association["top_rules"],
        },
        "methodology": data_service.risk_config(),
    }


def _export_frame(dataset: str, start: date | None, end: date | None, filters: dict) -> pd.DataFrame:
    if dataset == "users":
        frame = risk_service.filter_users(
            risk_levels=filters.get("risk_levels"),
            search=filters.get("search"),
            score_source=filters.get("score_source"),
            cluster_id=filters.get("cluster_id"),
        )
        return frame[list(USER_ROW_COLUMNS)].rename(columns=USER_ROW_COLUMNS)

    if dataset == "daily":
        period, _ = days_in_period(start, end)
        if filters.get("risk_levels"):
            period = period[period["risk_level"].isin(filters["risk_levels"])]
        if filters.get("search"):
            period = period[period["user_id"].astype(str).str.contains(filters["search"].strip().upper(), regex=False)]
        if filters.get("cluster_id") is not None:
            period = period[period["cluster_id"] == filters["cluster_id"]]
        return period[list(DAILY_EXPORT_COLUMNS)].rename(columns=DAILY_EXPORT_COLUMNS)

    if dataset == "anomalies":
        frame = anomaly_service.filter_anomalies(
            start,
            end,
            search=filters.get("search"),
            risk_levels=filters.get("risk_levels"),
            cluster_id=filters.get("cluster_id"),
        )
        return frame[list(anomaly_service.ANOMALY_COLUMNS)].rename(columns=anomaly_service.ANOMALY_COLUMNS)

    if dataset == "clusters":
        rows = clustering_service.clusters_overview()["clusters"]
        return pd.DataFrame([{key: row[key] for key in CLUSTER_EXPORT_COLUMNS} for row in rows])

    if dataset == "rules":
        frame = association_service.filter_rules(
            rule_set=filters.get("rule_set") or "filtered",
            min_support=filters.get("min_support") or 0.0,
            min_confidence=filters.get("min_confidence") or 0.0,
            min_lift=filters.get("min_lift") or 0.0,
            themes=filters.get("themes"),
            strengths=filters.get("strengths"),
            search=filters.get("search"),
            exclude_structural=bool(filters.get("exclude_structural")),
        )
        return frame[association_service.RULE_COLUMNS]

    raise ValueError(f"Unknown dataset: {dataset}")


def export_csv(dataset: str, start: date | None, end: date | None, filters: dict) -> tuple[str, str]:
    frame = _export_frame(dataset, start, end, filters)
    if "date" in frame.columns:
        frame = frame.assign(date=frame["date"].dt.strftime("%Y-%m-%d"))
    if "last_assessment" in frame.columns:
        frame = frame.assign(last_assessment=frame["last_assessment"].dt.strftime("%Y-%m-%d"))

    buffer = io.StringIO()
    frame.to_csv(buffer, index=False, lineterminator="\n")
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    filename = f"insider-threat-{dataset}-{stamp}.csv"
    logger.info("export dataset=%s rows=%d filters=%s start=%s end=%s", dataset, len(frame), filters, start, end)
    return buffer.getvalue(), filename
