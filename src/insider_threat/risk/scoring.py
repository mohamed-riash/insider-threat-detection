"""Hybrid daily and user risk scores (notebooks/10_hybrid_risk_assessment.ipynb).

Daily score (0-100) = weighted sum of three components:

* anomaly severity: how far below the most normal day a day's Isolation Forest
  score sits, scaled 0-100 across the dataset. This replaces the earlier
  percentile rank, which spread every day evenly over 0-100 and so gave an
  ordinary median day 50 severity points.
* behavioural deviation: see `deviation.py`.
* association evidence: the 0-1 pattern score from `models/association.py`, x100.

User score = the user's peak daily score over the whole period. Insider
incidents in CERT r4.2 last from 1 to about 60 days, so averaging a user's
~350 days buried short incidents, and replacing the full-period score with
the last 30 days hid anything older. The recent-window peak is still reported
next to the earlier peak so the dashboard can show the trend.
"""

from __future__ import annotations

import logging

import pandas as pd

from insider_threat import config
from insider_threat.io import read_user_days, write_csv, write_json
from insider_threat.risk import deviation as deviation_module

logger = logging.getLogger(__name__)

W = config.DAILY_SCORE_WEIGHTS


def risk_level(scores: pd.Series) -> pd.Series:
    levels = pd.cut(scores, bins=config.RISK_BINS, labels=config.RISK_LEVELS, right=False, include_lowest=True)
    if levels.isna().any():
        raise ValueError("Some scores fall outside 0-100.")
    return levels.astype(str)


def anomaly_severity(anomaly_score: pd.Series) -> pd.Series:
    """0 for the most normal day, 100 for the most anomalous one, linear in between."""
    unusualness = -anomaly_score
    spread = unusualness.max() - unusualness.min()
    if spread == 0:
        return pd.Series(0.0, index=anomaly_score.index)
    return ((unusualness - unusualness.min()) / spread * 100).clip(0, 100)


def score_days(integrated: pd.DataFrame) -> tuple[pd.DataFrame, pd.Series]:
    """Add component scores, the daily score and its level. Returns the frame and the evidence text."""
    daily = integrated.copy()
    deviation = deviation_module.compute(daily)
    daily["personal_deviation_score"] = deviation.personal_score
    daily["global_deviation_score"] = deviation.global_score
    daily["behavior_deviation_score"] = deviation.combined_score
    daily["anomaly_severity_score"] = anomaly_severity(daily["anomaly_score"])
    daily["association_evidence_component"] = (
        pd.to_numeric(daily["assoc_evidence_score"], errors="coerce").fillna(0).clip(0, 1) * 100
    )
    daily["daily_risk_score"] = (
        W["anomaly_severity"] * daily["anomaly_severity_score"]
        + W["behavioral_deviation"] * daily["behavior_deviation_score"]
        + W["association_evidence"] * daily["association_evidence_component"]
    ).clip(0, 100)
    daily["risk_level"] = risk_level(daily["daily_risk_score"])
    return daily, deviation_module.top_evidence(daily, deviation)


def _peaks(daily: pd.DataFrame) -> pd.DataFrame:
    by_user = daily.groupby("user")["daily_risk_score"]
    return pd.DataFrame({"peak": by_user.max(), "average": by_user.mean()})


def summarize_users(daily: pd.DataFrame) -> tuple[pd.DataFrame, pd.Timestamp, pd.Timestamp]:
    recent_end = daily["date_only"].max()
    recent_start = recent_end - pd.Timedelta(days=config.RECENT_WINDOW_DAYS - 1)
    in_recent = daily["date_only"] >= recent_start

    ordered = daily.sort_values(["user", "daily_risk_score", "date_only"], ascending=[True, False, True])
    peak_rows = ordered.drop_duplicates("user").set_index("user")
    grouped = daily.groupby("user")
    summary = pd.DataFrame(
        {
            "user_risk_score": peak_rows["daily_risk_score"],
            "peak_date": peak_rows["date_only"],
            "average_daily_risk": grouped["daily_risk_score"].mean(),
            "p90_daily_risk": grouped["daily_risk_score"].quantile(0.90),
            "observed_days": grouped.size(),
            "anomaly_days": grouped["prediction"].agg(lambda values: int((values == -1).sum())),
            "high_risk_days": grouped["risk_level"].agg(lambda values: int((values == "High").sum())),
            "critical_risk_days": grouped["risk_level"].agg(lambda values: int((values == "Critical").sum())),
            "cluster": grouped["cluster"].agg(lambda values: int(values.mode().iat[0])),
            "last_assessment": grouped["date_only"].max(),
        }
    )
    summary["user_risk_level"] = risk_level(summary["user_risk_score"])

    earlier, recent = _peaks(daily[~in_recent]), _peaks(daily[in_recent])
    summary["historical_user_risk_score"] = earlier["peak"]
    summary["historical_average_daily_score"] = earlier["average"]
    summary["recent_user_risk_score"] = recent["peak"]
    summary["recent_average_daily_score"] = recent["average"]

    columns = [
        "user_risk_score", "user_risk_level", "peak_date", "average_daily_risk", "p90_daily_risk",
        "historical_user_risk_score", "historical_average_daily_score",
        "recent_user_risk_score", "recent_average_daily_score",
        "observed_days", "anomaly_days", "high_risk_days", "critical_risk_days", "cluster", "last_assessment",
    ]  # fmt: skip
    return summary[columns].reset_index(), recent_start, recent_end


DAILY_COLUMNS = [
    "user", "date_only", "prediction", "anomaly_score", "anomaly_severity_score",
    "personal_deviation_score", "global_deviation_score", "behavior_deviation_score",
    "assoc_active_risk_items", "assoc_pattern_count", "assoc_max_lift", "assoc_top_pattern",
    "assoc_top_rule_id", "assoc_evidence_score", "association_evidence_component",
    "cluster", "daily_risk_score", "risk_level",
]  # fmt: skip


def risk_config(recent_start: pd.Timestamp, recent_end: pd.Timestamp) -> dict:
    return {
        "daily_score_weights": W,
        "user_score": "peak daily risk score over the whole period",
        "risk_level_thresholds": {
            level: [config.RISK_BINS[index], min(config.RISK_BINS[index + 1], 100)]
            for index, level in enumerate(config.RISK_LEVELS)
        },
        "deviation_weights": {"personal": config.DEVIATION_PERSONAL_WEIGHT, "global": config.DEVIATION_GLOBAL_WEIGHT},
        "recent_window_days": config.RECENT_WINDOW_DAYS,
        "recent_window_start": f"{recent_start:%Y-%m-%d}",
        "recent_window_end": f"{recent_end:%Y-%m-%d}",
        "notes": [
            "Scores are heuristic indicators, not calibrated probabilities.",
            "A high score is a reason to review evidence; it does not prove malicious intent.",
            "Anomaly severity scales the Isolation Forest score linearly to 0-100 across the dataset.",
            "Association evidence is scaled from 0-1 to 0-100.",
            "The user score is the peak daily score, so a short incident is not averaged away.",
            "Historical and recent scores are the peaks before and inside the recent window.",
            "See results/evaluation/ for how the scores rank the known r4.2 insiders.",
        ],
    }


def run(integrated: pd.DataFrame | None = None) -> pd.DataFrame:
    if integrated is None:
        integrated = read_user_days(
            config.INTEGRATED_FILE,
            "Run the 'integrate' stage first.",
            dtype={"assoc_top_pattern": str, "assoc_top_rule_id": str},
        )
    daily, evidence = score_days(integrated)
    users, recent_start, recent_end = summarize_users(daily)

    for column in ["daily_risk_score", "anomaly_severity_score", "behavior_deviation_score"]:
        if not daily[column].between(0, 100).all():
            raise ValueError(f"{column} has values outside 0-100.")

    write_csv(daily[DAILY_COLUMNS], config.DAILY_RISK_FILE)
    write_csv(daily[config.KEYS].assign(top_behavioral_evidence=evidence), config.RISK_FACTORS_FILE)
    write_csv(users, config.USER_RISK_FILE)
    write_json(risk_config(recent_start, recent_end), config.RISK_CONFIG_FILE)
    logger.info(
        "Daily levels: %s | user levels: %s",
        daily["risk_level"].value_counts().to_dict(),
        users["user_risk_level"].value_counts().to_dict(),
    )
    return daily
