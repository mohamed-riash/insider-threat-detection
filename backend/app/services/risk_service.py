from datetime import date

import numpy as np
import pandas as pd

from app.services import data_service
from app.services.common import (
    USER_ROW_COLUMNS,
    daily_timeline,
    days_in_period,
    level_distribution,
    paginate,
    period_user_peaks,
    records,
)

USER_SORT_COLUMNS = {
    "risk_score": "user_risk_score",
    "peak_date": "peak_date",
    "user_id": "user_id",
    "anomaly_days": "anomaly_days",
    "high_risk_days": "high_risk_days",
    "critical_risk_days": "critical_risk_days",
    "cluster_id": "cluster_id",
    "last_assessment": "last_assessment",
    "average_daily_risk": "average_daily_risk",
    "maximum_daily_risk": "maximum_daily_risk",
}

SCORE_BINS = np.arange(0, 105, 5)


def filter_users(
    risk_levels: list[str] | None = None,
    search: str | None = None,
    cluster_id: int | None = None,
    sort_by: str = "risk_score",
    sort_dir: str = "desc",
) -> pd.DataFrame:
    frame = data_service.users()
    if risk_levels:
        frame = frame[frame["user_risk_level"].isin(risk_levels)]
    if search:
        frame = frame[frame["user_id"].str.contains(search.strip().upper(), regex=False)]
    if cluster_id is not None:
        frame = frame[frame["cluster_id"] == cluster_id]
    column = USER_SORT_COLUMNS[sort_by]
    return frame.sort_values([column, "user_id"], ascending=[sort_dir == "asc", True], kind="stable")


def list_users(page: int, page_size: int, **filters) -> dict:
    frame = filter_users(**filters)
    page_frame, pagination = paginate(frame, page, page_size)
    return {"items": records(page_frame, USER_ROW_COLUMNS), "pagination": pagination}


def risk_summary(start: date | None, end: date | None) -> dict:
    period, period_info = days_in_period(start, end)
    peaks = period_user_peaks(period)

    histogram_counts, edges = np.histogram(peaks["peak_score"].clip(0, 100), bins=SCORE_BINS)
    flagged_users = period[period["risk_level"].isin(["High", "Critical"])]["user_id"].nunique()

    return {
        "period": period_info,
        "kpis": {
            "assessed_users": len(peaks),
            "average_user_score": float(peaks["peak_score"].mean()) if len(peaks) else None,
            "high_risk_users": int((peaks["peak_level"] == "High").sum()),
            "critical_risk_users": int((peaks["peak_level"] == "Critical").sum()),
            "users_with_flagged_days": int(flagged_users),
            "high_risk_days": int((period["risk_level"] == "High").sum()),
            "critical_risk_days": int((period["risk_level"] == "Critical").sum()),
            "average_daily_risk": float(period["daily_risk_score"].mean()) if len(period) else None,
        },
        "user_distribution": level_distribution(peaks["peak_level"]),
        "day_distribution": level_distribution(period["risk_level"]),
        "score_histogram": [
            {"bin_start": float(edges[index]), "bin_end": float(edges[index + 1]), "users": int(count)}
            for index, count in enumerate(histogram_counts)
        ],
        "timeline": daily_timeline(period),
        "thresholds": data_service.risk_config()["risk_level_thresholds"],
    }


def radar() -> dict:
    """Every user with just what the radar needs; small enough to send in one response."""
    users = data_service.users()
    return {
        "items": records(
            users.sort_values("user_id"),
            {
                "user_id": "user_id",
                "user_risk_score": "risk_score",
                "user_risk_level": "risk_level",
                "cluster_id": "cluster_id",
                "anomaly_days": "anomaly_days",
            },
        )
    }
