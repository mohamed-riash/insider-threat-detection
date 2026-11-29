"""Reshapes results/evaluation/ for the dashboard's Evaluation page."""

from app.services import data_service
from app.services.common import NotFoundError, records

# Short paraphrases of the CERT r4.2 scenario descriptions.
SCENARIOS = {
    1: (
        "Starts logging in after hours and using a removable drive, which they did not do before, "
        "uploads data to wikileaks.org and leaves soon after. The upload is in the web logs, which this project does not use."
    ),
    2: (
        "Looks for jobs and contacts a competitor, then copies data to a thumb drive at a much higher "
        "rate than before leaving the company."
    ),
    3: (
        "A disgruntled system administrator moves a keylogger to a supervisor's machine on a thumb drive, "
        "then uses the captured logins to send an alarming mass email and leaves."
    ),
}

INSIDER_COLUMNS = {
    "user": "user_id",
    "scenario": "scenario",
    "start": "start",
    "end": "end",
    "rank": "rank",
    "user_risk_score": "risk_score",
    "user_risk_level": "risk_level",
    "peak_date": "peak_date",
    "peak_in_incident": "peak_in_incident",
    "peak_days_from_incident": "peak_days_from_incident",
    "best_incident_day_score": "best_incident_day_score",
}


def evaluation() -> dict:
    summary = data_service.evaluation()
    ranking = data_service.insider_ranking()
    if summary is None or ranking is None:
        raise NotFoundError("No evaluation results yet. Run: python -m insider_threat run --stage evaluate")

    user_level = summary["user_level"]
    day_level = summary["day_level"]
    return {
        **{key: summary[key] for key in ("dataset", "insiders", "users", "user_days", "incident_days", "note")},
        "user_level": {
            **{key: user_level[key] for key in ("positives", "total", "base_rate", "roc_auc", "average_precision")},
            "at_k": [{"k": int(k), **values} for k, values in user_level["at_k"].items()],
            "by_risk_level": [{"risk_level": level, **counts} for level, counts in user_level["by_risk_level"].items()],
        },
        "day_level": {
            **{key: day_level[key] for key in ("positives", "total", "base_rate", "roc_auc", "average_precision")},
            "components": [{"component": name, "roc_auc": value} for name, value in day_level["components"].items()],
            "isolation_forest_flags": day_level["isolation_forest_flags"],
            "high_or_critical_days": day_level["high_or_critical_days"],
        },
        "aggregation_comparison": summary["aggregation_comparison"],
        "by_scenario": [
            {**row, "description": SCENARIOS.get(int(row["scenario"]), "")} for row in summary["by_scenario"]
        ],
        "insider_ranking": records(ranking.sort_values("rank"), INSIDER_COLUMNS),
    }
