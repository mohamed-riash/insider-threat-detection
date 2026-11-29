import math
from datetime import date

import numpy as np
import pandas as pd

from app.core.config import RISK_LEVELS
from app.services import data_service


class NotFoundError(LookupError):
    pass


class InvalidPeriodError(ValueError):
    """The requested dates do not overlap the dataset."""


RISK_BINS = [0, 25, 50, 75, 100.0001]  # same bands as the pipeline; 100 is Critical


def resolve_period(start: date | None, end: date | None) -> tuple[pd.Timestamp, pd.Timestamp]:
    first, last = data_service.dataset_bounds()
    start_ts = max(pd.Timestamp(start), first) if start else first
    end_ts = min(pd.Timestamp(end), last) if end else last
    if start_ts > end_ts:
        raise InvalidPeriodError(
            f"The requested period is outside the dataset range ({first.date()} to {last.date()})."
        )
    return start_ts, end_ts


def period_payload(start_ts: pd.Timestamp, end_ts: pd.Timestamp) -> dict:
    first, last = data_service.dataset_bounds()
    return {
        "start_date": start_ts.date(),
        "end_date": end_ts.date(),
        "dataset_start_date": first.date(),
        "dataset_end_date": last.date(),
    }


def days_in_period(start: date | None, end: date | None) -> tuple[pd.DataFrame, dict]:
    start_ts, end_ts = resolve_period(start, end)
    days = data_service.user_days()
    return days[days["date"].between(start_ts, end_ts)], period_payload(start_ts, end_ts)


def clean(value):
    """Convert pandas / numpy scalars to JSON-friendly Python values."""
    if value is None:
        return None
    if isinstance(value, pd.Timestamp):
        return value.date()
    if isinstance(value, (np.bool_, bool)):
        return bool(value)
    if isinstance(value, np.integer):
        return int(value)
    if isinstance(value, (np.floating, float)):
        return None if math.isnan(value) or math.isinf(value) else float(value)
    if value is pd.NA or value is pd.NaT:
        return None
    return value


def records(frame: pd.DataFrame, columns: dict[str, str] | list[str]) -> list[dict]:
    """Rows as dicts. `columns` maps source column -> output name (or lists names kept as-is)."""
    mapping = columns if isinstance(columns, dict) else {column: column for column in columns}
    subset = frame[list(mapping)].rename(columns=mapping)
    return [{key: clean(value) for key, value in row.items()} for row in subset.to_dict("records")]


def paginate(frame: pd.DataFrame, page: int, page_size: int) -> tuple[pd.DataFrame, dict]:
    total = len(frame)
    pages = max(1, math.ceil(total / page_size))
    page = min(page, pages)
    start = (page - 1) * page_size
    return frame.iloc[start : start + page_size], {
        "page": page,
        "page_size": page_size,
        "total": total,
        "pages": pages,
    }


def risk_levels(scores: pd.Series) -> pd.Series:
    return pd.cut(scores, bins=RISK_BINS, labels=RISK_LEVELS, right=False, include_lowest=True)


def period_user_peaks(period: pd.DataFrame) -> pd.DataFrame:
    """Each user's peak daily score inside the period and the level of that score.

    The user risk score is the peak day over the whole dataset, so over the full
    period this matches user_risk_summary.csv exactly, and over a shorter period
    it answers "who had a high-risk day in this window".
    """
    peaks = period.groupby("user_id", observed=True)["daily_risk_score"].max().rename("peak_score").reset_index()
    peaks["peak_level"] = risk_levels(peaks["peak_score"])
    return peaks


def level_distribution(levels: pd.Series) -> list[dict]:
    total = len(levels)
    counts = levels.value_counts().reindex(RISK_LEVELS, fill_value=0)
    return [
        {"risk_level": level, "count": int(count), "percentage": count / total * 100 if total else 0.0}
        for level, count in counts.items()
    ]


def daily_timeline(days: pd.DataFrame) -> list[dict]:
    frame = (
        days.groupby("date")
        .agg(
            user_day_count=("user_id", "size"),
            average_risk_score=("daily_risk_score", "mean"),
            maximum_risk_score=("daily_risk_score", "max"),
            anomaly_days=("is_anomaly", "sum"),
            high_risk_days=("risk_level", lambda levels: int((levels == "High").sum())),
            critical_risk_days=("risk_level", lambda levels: int((levels == "Critical").sum())),
        )
        .reset_index()
    )
    return records(
        frame,
        [
            "date",
            "user_day_count",
            "average_risk_score",
            "maximum_risk_score",
            "anomaly_days",
            "high_risk_days",
            "critical_risk_days",
        ],
    )


USER_SUMMARY_COLUMNS = {
    "user_id": "user_id",
    "user_risk_score": "risk_score",
    "user_risk_level": "risk_level",
    "peak_date": "peak_date",
    "anomaly_days": "anomaly_days",
    "high_risk_days": "high_risk_days",
    "critical_risk_days": "critical_risk_days",
    "cluster_id": "cluster_id",
    "last_assessment": "last_assessment",
}

USER_ROW_COLUMNS = {
    **USER_SUMMARY_COLUMNS,
    "historical_user_risk_score": "historical_risk_score",
    "recent_user_risk_score": "recent_risk_score",
    "average_daily_risk": "average_daily_risk",
    "maximum_daily_risk": "maximum_daily_risk",
    "observed_days": "observed_days",
}

ALERT_COLUMNS = {
    "user_id": "user_id",
    "date": "date",
    "daily_risk_score": "risk_score",
    "risk_level": "risk_level",
    "is_anomaly": "is_anomaly",
    "cluster_id": "cluster_id",
    "assoc_top_pattern": "top_pattern",
}
