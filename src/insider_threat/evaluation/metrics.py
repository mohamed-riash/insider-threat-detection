"""How well the risk scores rank the known insiders and their incident days."""

from __future__ import annotations

import logging

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, roc_auc_score

from insider_threat import config
from insider_threat.evaluation.labels import label_days, load_insiders
from insider_threat.io import read_user_days, require, write_csv, write_json

logger = logging.getLogger(__name__)

# A peak day within a week of the incident window points the analyst to the right period.
PEAK_NEAR_DAYS = 7


def ranking_metrics(labels: pd.Series, scores: pd.Series, top_k: list[int]) -> dict:
    """ROC AUC, average precision and precision / recall in the top k."""
    labels = labels.astype(bool).to_numpy()
    scores = scores.astype(float).to_numpy()
    order = np.argsort(-scores, kind="stable")
    positives = int(labels.sum())
    at_k = {}
    for k in top_k:
        hits = int(labels[order[:k]].sum())
        at_k[str(k)] = {"hits": hits, "precision": hits / k, "recall": hits / positives if positives else 0.0}
    return {
        "positives": positives,
        "total": int(len(labels)),
        "base_rate": positives / len(labels),
        "roc_auc": float(roc_auc_score(labels, scores)),
        "average_precision": float(average_precision_score(labels, scores)),
        "at_k": at_k,
    }


def flag_metrics(labels: pd.Series, flagged: pd.Series) -> dict:
    labels, flagged = labels.astype(bool), flagged.astype(bool)
    hits = int((labels & flagged).sum())
    return {
        "flagged": int(flagged.sum()),
        "true_positives": hits,
        "precision": hits / flagged.sum() if flagged.sum() else 0.0,
        "recall": hits / labels.sum() if labels.sum() else 0.0,
    }


def aggregation_comparison(daily: pd.DataFrame, is_insider: pd.Series) -> list[dict]:
    """The chosen user aggregation (peak) next to the alternatives it was compared with."""
    by_user = daily.groupby("user")["daily_risk_score"]
    high = daily["risk_level"].isin(["High", "Critical"]).groupby(daily["user"]).mean() * 100
    candidates = {
        "Peak day (used)": by_user.max(),
        "Mean of top 3 days": by_user.apply(lambda values: values.nlargest(3).mean()),
        "90th percentile day": by_user.quantile(0.90),
        "Average day": by_user.mean(),
        "Previous formula (0.5 mean + 0.3 p90 + 0.2 high-day %)": (
            0.5 * by_user.mean() + 0.3 * by_user.quantile(0.90) + 0.2 * high
        ),
    }
    rows = []
    for name, scores in candidates.items():
        labels = is_insider.reindex(scores.index)
        metrics = ranking_metrics(labels, scores, [50])
        rows.append(
            {
                "method": name,
                "roc_auc": metrics["roc_auc"],
                "average_precision": metrics["average_precision"],
                "insiders_in_top_50": metrics["at_k"]["50"]["hits"],
            }
        )
    return rows


def evaluate() -> dict:
    insiders = load_insiders()
    users = pd.read_csv(require(config.USER_RISK_FILE, "Run the 'risk' stage first."))
    daily = read_user_days(config.DAILY_RISK_FILE, "Run the 'risk' stage first.", usecols=[
        "user", "date_only", "prediction", "anomaly_score", "anomaly_severity_score",
        "behavior_deviation_score", "association_evidence_component", "daily_risk_score", "risk_level",
    ])  # fmt: skip

    insider_set = set(insiders["user"])
    users["is_insider"] = users["user"].isin(insider_set)
    users["rank"] = users["user_risk_score"].rank(ascending=False, method="min").astype(int)
    daily["is_incident_day"] = label_days(daily, insiders)

    user_level = ranking_metrics(users["is_insider"], users["user_risk_score"], config.EVALUATION_TOP_K)
    user_level["by_risk_level"] = {
        level: {
            "users": int((users["user_risk_level"] == level).sum()),
            "insiders": int(((users["user_risk_level"] == level) & users["is_insider"]).sum()),
        }
        for level in config.RISK_LEVELS
    }

    day_level = ranking_metrics(daily["is_incident_day"], daily["daily_risk_score"], [100, 500, 1000])
    day_level["components"] = {
        name: float(roc_auc_score(daily["is_incident_day"], daily[column]))
        for name, column in {
            "anomaly_severity": "anomaly_severity_score",
            "behavioral_deviation": "behavior_deviation_score",
            "association_evidence": "association_evidence_component",
        }.items()
    }
    day_level["isolation_forest_flags"] = flag_metrics(daily["is_incident_day"], daily["prediction"] == -1)
    day_level["high_or_critical_days"] = flag_metrics(
        daily["is_incident_day"], daily["risk_level"].isin(["High", "Critical"])
    )

    # Per insider: where they rank and whether their peak day is inside the incident.
    ranking = insiders.merge(
        users[["user", "user_risk_score", "user_risk_level", "rank", "peak_date"]], on="user", how="left"
    )
    peak = pd.to_datetime(ranking["peak_date"])
    ranking["peak_in_incident"] = (peak >= ranking["start"]) & (peak <= ranking["end"])
    # Days from the incident window to the peak day: negative = before it, 0 = inside, positive = after it.
    before = (peak - ranking["start"]).dt.days.where(peak < ranking["start"], 0)
    after = (peak - ranking["end"]).dt.days.where(peak > ranking["end"], 0)
    ranking["peak_days_from_incident"] = (before + after).astype(int)
    near = ranking["peak_days_from_incident"].abs() <= PEAK_NEAR_DAYS
    incident_days = daily[daily["is_incident_day"]]
    best_incident_day = incident_days.groupby("user")["daily_risk_score"].max()
    ranking["best_incident_day_score"] = ranking["user"].map(best_incident_day)
    ranking = ranking.sort_values("rank")

    scenarios = (
        ranking.assign(peak_near_incident=near)
        .groupby("scenario")
        .agg(
            insiders=("user", "size"),
            median_rank=("rank", "median"),
            best_rank=("rank", "min"),
            in_top_50=("rank", lambda ranks: int((ranks <= 50).sum())),
            in_top_100=("rank", lambda ranks: int((ranks <= 100).sum())),
            high_or_critical=("user_risk_level", lambda levels: int(levels.isin(["High", "Critical"]).sum())),
            peak_in_incident=("peak_in_incident", "sum"),
            peak_near_incident=("peak_near_incident", "sum"),
        )
        .reset_index()
    )
    scenario_days = daily.assign(scenario=daily["user"].map(insiders.set_index("user")["scenario"]))
    scenarios["incident_days"] = scenarios["scenario"].map(
        scenario_days[scenario_days["is_incident_day"]].groupby("scenario").size()
    )
    scenarios["incident_day_auc"] = [
        float(roc_auc_score(
            daily["is_incident_day"] & (scenario_days["scenario"] == scenario), daily["daily_risk_score"]
        ))
        for scenario in scenarios["scenario"]
    ]  # fmt: skip

    summary = {
        "dataset": f"CERT r{config.DATASET_RELEASE}",
        "insiders": len(insiders),
        "users": len(users),
        "user_days": len(daily),
        "incident_days": int(daily["is_incident_day"].sum()),
        "note": (
            "Labels are used only for evaluation; no model, weight or threshold is fitted on them. "
            "The user aggregation (peak day) was chosen because incidents are short; the comparison "
            "below was measured on the same labels, so treat small differences between methods with caution."
        ),
        "user_level": user_level,
        "day_level": day_level,
        "aggregation_comparison": aggregation_comparison(daily, users.set_index("user")["is_insider"]),
        "by_scenario": scenarios.to_dict("records"),
    }
    write_json(summary, config.EVALUATION_SUMMARY_FILE)
    write_csv(scenarios, config.EVALUATION_SCENARIOS_FILE)
    write_csv(ranking, config.EVALUATION_INSIDERS_FILE)
    logger.info(
        "User AUC %.3f, insiders in top 50: %d / %d",
        user_level["roc_auc"],
        user_level["at_k"]["50"]["hits"],
        len(insiders),
    )
    return summary


run = evaluate
