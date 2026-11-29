from datetime import date

import numpy as np
import pandas as pd

from app.core.config import BEHAVIOR_FEATURES, FEATURE_LABELS
from app.services import data_service
from app.services.common import days_in_period, records

TREND_FEATURES = [
    "login_count",
    "after_hours_login",
    "weekend_login",
    "usb_connect_count",
    "usb_after_hours",
    "file_copy_count",
    "file_after_hours",
    "email_count",
    "external_email_count",
    "email_after_hours",
    "total_attachments",
]

SOURCES = {
    "logon": {"total": "login_count", "after_hours": "after_hours_login", "weekend": "weekend_login"},
    "usb": {"total": "usb_connect_count", "after_hours": "usb_after_hours", "weekend": "usb_weekend_count"},
    "file": {"total": "file_copy_count", "after_hours": "file_after_hours", "weekend": "file_weekend_count"},
    "email": {"total": "email_count", "after_hours": "email_after_hours", "weekend": "email_weekend_count"},
}

DISTRIBUTION_FEATURES = [
    "login_count",
    "usb_connect_count",
    "file_copy_count",
    "email_count",
    "external_email_count",
    "total_attachments",
]

WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
MAX_HISTOGRAM_BINS = 30


def _distribution(values: pd.Series) -> dict:
    active = values[values > 0]
    if active.empty:
        return {"active_days": 0, "zero_days": int(len(values)), "bins": [], "p99": None, "max": None}
    cap = float(active.quantile(0.99))
    upper = max(int(np.ceil(cap)), 1)
    width = max(1, int(np.ceil(upper / MAX_HISTOGRAM_BINS)))
    edges = np.arange(1, upper + width + 1, width)
    counts, _ = np.histogram(active.clip(upper=edges[-1] - 1), bins=edges)
    return {
        "active_days": int(len(active)),
        "zero_days": int(len(values) - len(active)),
        "p99": cap,
        "max": float(active.max()),
        "bins": [
            {"bin_start": int(edges[i]), "bin_end": int(edges[i + 1] - 1), "days": int(counts[i])}
            for i in range(len(counts))
        ],
    }


def activity(start: date | None, end: date | None) -> dict:
    period, period_info = days_in_period(start, end)
    total_days = len(period)

    daily = period.groupby("date")[TREND_FEATURES].sum().reset_index()
    daily["active_users"] = period.groupby("date")["user_id"].size().to_numpy()

    weekday = period.assign(weekday=period["date"].dt.weekday)
    weekday_profile = weekday.groupby("weekday").agg(
        user_days=("user_id", "size"),
        **{f"{source}_events": (columns["total"], "sum") for source, columns in SOURCES.items()},
    )
    weekday_profile = weekday_profile.reindex(range(7), fill_value=0).reset_index()
    weekday_profile["weekday"] = weekday_profile["weekday"].map(lambda index: WEEKDAYS[index])

    sources = []
    for source, columns in SOURCES.items():
        total = float(period[columns["total"]].sum())
        sources.append(
            {
                "source": source,
                "events": total,
                "per_user_day": total / total_days if total_days else 0.0,
                "active_day_share_percent": float((period[columns["total"]] > 0).mean() * 100) if total_days else 0.0,
                "after_hours_share_percent": float(period[columns["after_hours"]].sum()) / total * 100
                if total
                else 0.0,
                "weekend_share_percent": float(period[columns["weekend"]].sum()) / total * 100 if total else 0.0,
            }
        )

    hourly = data_service.hourly_activity()
    hourly_payload = None
    if hourly is not None:
        by_hour = hourly.pivot_table(index="hour", columns="source", values="events", aggfunc="sum", fill_value=0)
        by_hour = by_hour.reindex(range(24), fill_value=0)
        heatmap = (
            hourly.groupby(["weekday", "hour"])["events"]
            .sum()
            .unstack(fill_value=0)
            .reindex(index=range(7), columns=range(24), fill_value=0)
        )
        hourly_payload = {
            "scope": "Full dataset (built from data/cleaned by scripts/build_activity_profile.py)",
            "by_hour": [
                {"hour": int(hour), **{source: int(by_hour.loc[hour, source]) for source in by_hour.columns}}
                for hour in by_hour.index
            ],
            "weekday_hour": [
                {"weekday": WEEKDAYS[day], "hours": [int(value) for value in heatmap.loc[day]]} for day in heatmap.index
            ],
        }

    return {
        "period": period_info,
        "total_user_days": total_days,
        "sources": sources,
        "trend_features": [{"feature": feature, "label": FEATURE_LABELS[feature]} for feature in TREND_FEATURES],
        "daily": records(daily, ["date", "active_users", *TREND_FEATURES]),
        "weekday_profile": records(
            weekday_profile, ["weekday", "user_days", *[f"{source}_events" for source in SOURCES]]
        ),
        "hourly": hourly_payload,
        "distributions": [
            {"feature": feature, "label": FEATURE_LABELS[feature], **_distribution(period[feature])}
            for feature in DISTRIBUTION_FEATURES
        ],
        "feature_summary": [
            {
                "feature": feature,
                "label": FEATURE_LABELS[feature],
                "mean": float(period[feature].mean()) if total_days else None,
                "median": float(period[feature].median()) if total_days else None,
                "p95": float(period[feature].quantile(0.95)) if total_days else None,
                "max": float(period[feature].max()) if total_days else None,
                "active_day_share_percent": float((period[feature] > 0).mean() * 100) if total_days else 0.0,
            }
            for feature in BEHAVIOR_FEATURES
        ],
    }
