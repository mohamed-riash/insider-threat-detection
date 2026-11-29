from datetime import date

import numpy as np
import pandas as pd

from app.core.config import RISK_LEVELS
from app.services import data_service
from app.services.common import days_in_period, paginate, records

HISTOGRAM_BINS = 40

ANOMALY_COLUMNS = {
    "user_id": "user_id",
    "date": "date",
    "anomaly_score": "anomaly_score",
    "anomaly_severity_score": "severity",
    "daily_risk_score": "risk_score",
    "risk_level": "risk_level",
    "cluster_id": "cluster_id",
    "assoc_top_pattern": "top_pattern",
}

ANOMALY_SORT_COLUMNS = {
    "anomaly_score": "anomaly_score",
    "date": "date",
    "risk_score": "daily_risk_score",
    "user_id": "user_id",
}


def anomaly_summary(start: date | None, end: date | None, top_users_limit: int) -> dict:
    period, period_info = days_in_period(start, end)
    anomalies = period[period["is_anomaly"]]
    total = len(period)

    histogram = []
    if total:
        edges = np.histogram_bin_edges(period["anomaly_score"], bins=HISTOGRAM_BINS)
        normal_counts, _ = np.histogram(period.loc[~period["is_anomaly"], "anomaly_score"], bins=edges)
        anomaly_counts, _ = np.histogram(anomalies["anomaly_score"], bins=edges)
        histogram = [
            {
                "bin_start": float(edges[index]),
                "bin_end": float(edges[index + 1]),
                "normal": int(normal_counts[index]),
                "anomaly": int(anomaly_counts[index]),
            }
            for index in range(len(normal_counts))
        ]

    timeline = (
        period.groupby("date").agg(user_days=("user_id", "size"), anomaly_days=("is_anomaly", "sum")).reset_index()
    )
    timeline["anomaly_rate_percent"] = timeline["anomaly_days"] / timeline["user_days"] * 100

    by_level = (
        pd.crosstab(period["risk_level"], period["is_anomaly"]).reindex(
            index=RISK_LEVELS, columns=[False, True], fill_value=0
        )
        if total
        else pd.DataFrame(0, index=RISK_LEVELS, columns=[False, True])
    )
    by_cluster = (
        period.groupby("cluster_id")
        .agg(user_days=("user_id", "size"), anomaly_days=("is_anomaly", "sum"))
        .reset_index()
        .sort_values("cluster_id")
    )
    by_cluster["anomaly_rate_percent"] = by_cluster["anomaly_days"] / by_cluster["user_days"] * 100

    users = data_service.users().set_index("user_id")
    top = (
        period.groupby("user_id", observed=True)
        .agg(anomaly_days=("is_anomaly", "sum"), observed_days=("date", "size"), lowest_score=("anomaly_score", "min"))
        .reset_index()
    )
    top = top[top["anomaly_days"] > 0].sort_values(["anomaly_days", "lowest_score"], ascending=[False, True])
    top = top.head(top_users_limit)
    top["user_id"] = top["user_id"].astype(str)
    top["anomaly_rate_percent"] = top["anomaly_days"] / top["observed_days"] * 100
    top["risk_level"] = top["user_id"].map(users["user_risk_level"]).astype(str)
    top["risk_score"] = top["user_id"].map(users["user_risk_score"])

    boundary = None
    if len(anomalies) and len(anomalies) < total:
        boundary = float(
            (anomalies["anomaly_score"].max() + period.loc[~period["is_anomaly"], "anomaly_score"].min()) / 2
        )

    return {
        "period": period_info,
        "kpis": {
            "total_user_days": total,
            "anomaly_days": len(anomalies),
            "normal_days": total - len(anomalies),
            "anomaly_rate_percent": len(anomalies) / total * 100 if total else 0.0,
            "users_with_anomalies": int(anomalies["user_id"].nunique()),
            "anomalies_not_high_risk": int((~anomalies["risk_level"].isin(["High", "Critical"])).sum()),
            "decision_boundary": boundary,
        },
        "histogram": histogram,
        "timeline": records(timeline, ["date", "user_days", "anomaly_days", "anomaly_rate_percent"]),
        "by_risk_level": [
            {"risk_level": level, "normal": int(by_level.loc[level, False]), "anomaly": int(by_level.loc[level, True])}
            for level in RISK_LEVELS
        ],
        "by_cluster": records(by_cluster, ["cluster_id", "user_days", "anomaly_days", "anomaly_rate_percent"]),
        "top_users": records(
            top,
            [
                "user_id",
                "anomaly_days",
                "observed_days",
                "anomaly_rate_percent",
                "lowest_score",
                "risk_level",
                "risk_score",
            ],
        ),
    }


def filter_anomalies(
    start: date | None,
    end: date | None,
    search: str | None = None,
    risk_levels: list[str] | None = None,
    cluster_id: int | None = None,
    sort_by: str = "anomaly_score",
    sort_dir: str = "asc",
) -> pd.DataFrame:
    period, _ = days_in_period(start, end)
    frame = period[period["is_anomaly"]]
    if search:
        frame = frame[frame["user_id"].astype(str).str.contains(search.strip().upper(), regex=False)]
    if risk_levels:
        frame = frame[frame["risk_level"].isin(risk_levels)]
    if cluster_id is not None:
        frame = frame[frame["cluster_id"] == cluster_id]
    column = ANOMALY_SORT_COLUMNS[sort_by]
    return frame.sort_values(column, ascending=sort_dir == "asc", kind="stable")


def list_anomalies(page: int, page_size: int, **filters) -> dict:
    frame = filter_anomalies(**filters)
    page_frame, pagination = paginate(frame, page, page_size)
    return {"items": records(page_frame, ANOMALY_COLUMNS), "pagination": pagination}
