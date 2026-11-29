from datetime import date

from app.services import data_service
from app.services.common import (
    ALERT_COLUMNS,
    USER_SUMMARY_COLUMNS,
    daily_timeline,
    days_in_period,
    level_distribution,
    period_user_peaks,
    records,
)

ALERT_LEVELS = ["High", "Critical"]


def build_overview(start: date | None, end: date | None, alerts_limit: int, top_users_limit: int) -> dict:
    period, period_info = days_in_period(start, end)
    users = data_service.users()

    user_days = len(period)
    anomaly_days = int(period["is_anomaly"].sum())
    distribution = level_distribution(period["risk_level"])
    peaks = period_user_peaks(period)
    by_level = {item["risk_level"]: item["count"] for item in distribution}

    kpis = {
        "total_users": int(period["user_id"].nunique()),
        "total_user_days": user_days,
        "anomaly_days": anomaly_days,
        "anomaly_rate_percent": anomaly_days / user_days * 100 if user_days else 0.0,
        "high_risk_days": by_level["High"],
        "critical_risk_days": by_level["Critical"],
        "average_daily_risk": float(period["daily_risk_score"].mean()) if user_days else None,
        # Users whose peak day in the selected period reached the level.
        "high_risk_users": int((peaks["peak_level"] == "High").sum()),
        "critical_risk_users": int((peaks["peak_level"] == "Critical").sum()),
        "assessed_users": len(users),
    }

    alerts = (
        period[period["risk_level"].isin(ALERT_LEVELS)]
        .sort_values(["date", "daily_risk_score"], ascending=[False, False])
        .head(alerts_limit)
    )
    top_users = users.sort_values("user_risk_score", ascending=False).head(top_users_limit)

    return {
        "period": period_info,
        "kpis": kpis,
        "risk_distribution": [
            {"risk_level": item["risk_level"], "user_day_count": item["count"], "percentage": item["percentage"]}
            for item in distribution
        ],
        "timeline": daily_timeline(period),
        "recent_alerts": records(alerts, ALERT_COLUMNS),
        "top_risk_users": records(top_users, USER_SUMMARY_COLUMNS),
    }
