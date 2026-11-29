"""Loads the analysis outputs once and exposes them with API column names.

The CSVs use `user`, `cluster` and `date_only`; the API contract uses
`user_id`, `cluster_id` and `date`, so the rename happens here and nowhere else.
"""

import json
from functools import lru_cache

import numpy as np
import pandas as pd

from app.core import config

RENAMES = {"user": "user_id", "cluster": "cluster_id", "date_only": "date"}
PLACEHOLDERS = {"No matching pattern": None, "None": None, "": None}
KEY = ["user_id", "date"]


def _read(path, **kwargs) -> pd.DataFrame:
    return pd.read_csv(path, **kwargs).rename(columns=RENAMES)


def _parse_dates(frame: pd.DataFrame, *columns: str) -> pd.DataFrame:
    for column in columns:
        frame[column] = pd.to_datetime(frame[column], format="%Y-%m-%d")
    return frame


@lru_cache(maxsize=1)
def user_days() -> pd.DataFrame:
    """One row per user-day: risk scores, model outputs, features and evidence."""
    daily = _parse_dates(_read(config.DAILY_RISK_FILE), "date")
    daily["is_anomaly"] = daily["prediction"].eq(-1)
    for column in ("assoc_top_pattern", "assoc_top_rule_id"):
        daily[column] = daily[column].replace(PLACEHOLDERS).astype("object")
        daily[column] = daily[column].where(daily[column].notna(), None)

    features = _parse_dates(
        _read(
            config.INTEGRATED_FILE,
            usecols=["user", "date_only", *config.BEHAVIOR_FEATURES, "assoc_pattern_flag", "assoc_user_flag_rate"],
        ),
        "date",
    )
    evidence = _parse_dates(
        _read(config.RISK_FACTORS_FILE, usecols=["user", "date_only", "top_behavioral_evidence"]),
        "date",
    )

    frame = daily.merge(features, on=KEY, how="left", validate="one_to_one")
    frame = frame.merge(evidence, on=KEY, how="left", validate="one_to_one")
    frame["risk_level"] = pd.Categorical(frame["risk_level"], categories=config.RISK_LEVELS, ordered=True)
    frame["user_id"] = frame["user_id"].astype("category")
    return frame.sort_values(KEY).reset_index(drop=True)


@lru_cache(maxsize=1)
def users() -> pd.DataFrame:
    """One row per user from user_risk_summary.csv, plus two counts taken from the days."""
    frame = _parse_dates(_read(config.USER_RISK_FILE), "last_assessment", "peak_date")
    stats = (
        user_days()
        .groupby("user_id", observed=True)
        .agg(first_seen=("date", "min"), pattern_days=("assoc_pattern_flag", "sum"))
        .reset_index()
    )
    stats["user_id"] = stats["user_id"].astype(str)
    frame = frame.merge(stats, on="user_id", how="left", validate="one_to_one")
    # The user score is the peak day, so the maximum daily risk is the same number.
    frame["maximum_daily_risk"] = frame["user_risk_score"]
    frame["user_risk_level"] = pd.Categorical(frame["user_risk_level"], categories=config.RISK_LEVELS, ordered=True)
    return frame


@lru_cache(maxsize=1)
def population_means() -> pd.Series:
    """Average of every behaviour feature over all user-days (fixed for a given dataset)."""
    return user_days()[config.BEHAVIOR_FEATURES].mean()


@lru_cache(maxsize=1)
def evaluation() -> dict | None:
    if not config.EVALUATION_SUMMARY_FILE.exists():
        return None
    return json.loads(config.EVALUATION_SUMMARY_FILE.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def insider_ranking() -> pd.DataFrame | None:
    if not config.EVALUATION_INSIDERS_FILE.exists():
        return None
    return _parse_dates(pd.read_csv(config.EVALUATION_INSIDERS_FILE), "start", "end", "peak_date")


@lru_cache(maxsize=1)
def risk_config() -> dict:
    return json.loads(config.RISK_CONFIG_FILE.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def clustering_evaluation() -> dict | None:
    if not config.CLUSTERING_EVALUATION_FILE.exists():
        return None
    return json.loads(config.CLUSTERING_EVALUATION_FILE.read_text(encoding="utf-8"))


ITEM_CATEGORIES = (
    ("LOGIN", "login"),
    ("USB", "usb"),
    ("FILE", "file"),
    ("EMAIL", "email"),
    ("ATTACHMENT", "email"),
)


def _item_category(item: str) -> str:
    for token, category in ITEM_CATEGORIES:
        if token in item:
            return category
    return "other"


def rule_theme(itemset: str) -> str:
    """Same theme rule as notebooks/07_association_rules.ipynb, extended to every item."""
    categories = {_item_category(item) for item in itemset.split(" + ")}
    if categories & {"usb", "file"}:
        return "USB / files"
    if "email" in categories:
        return "Email"
    return "Login"


def rule_strength(lift: float) -> str:
    if lift >= 5.0:
        return "Strong"
    if lift >= 2.0:
        return "Moderate"
    return "Weak"


@lru_cache(maxsize=1)
def rules() -> pd.DataFrame:
    frame = pd.read_csv(config.RULES_ALL_FILE)
    filtered = set(pd.read_csv(config.RULES_FILTERED_FILE, usecols=["rule_id"])["rule_id"])
    distinct = set(pd.read_csv(config.RULES_DISTINCT_FILE, usecols=["rule_id"])["rule_id"])
    top = set(pd.read_csv(config.RULES_TOP_FILE, usecols=["rule_id"])["rule_id"])
    scoring = set(pd.read_csv(config.SCORING_PATTERNS_FILE, usecols=["rule_id"])["rule_id"])

    frame["theme"] = frame["itemset"].map(rule_theme)
    frame["strength"] = frame["lift"].map(rule_strength)
    frame["is_filtered"] = frame["rule_id"].isin(filtered)
    frame["is_distinct"] = frame["rule_id"].isin(distinct)
    frame["is_top"] = frame["rule_id"].isin(top)
    frame["is_scoring_pattern"] = frame["rule_id"].isin(scoring)
    frame["conviction"] = frame["conviction"].replace([np.inf, -np.inf], np.nan)
    return frame


@lru_cache(maxsize=1)
def rules_funnel() -> pd.DataFrame:
    return pd.read_csv(config.RULES_FUNNEL_FILE)


@lru_cache(maxsize=1)
def frequent_itemsets() -> pd.DataFrame:
    return pd.read_csv(config.FREQUENT_ITEMSETS_FILE)


@lru_cache(maxsize=1)
def hourly_activity() -> pd.DataFrame | None:
    if not config.HOURLY_ACTIVITY_FILE.exists():
        return None
    return pd.read_csv(config.HOURLY_ACTIVITY_FILE)


def dataset_bounds() -> tuple[pd.Timestamp, pd.Timestamp]:
    dates = user_days()["date"]
    return dates.min(), dates.max()


def warm_up() -> None:
    users()
    population_means()
    rules()
    rules_funnel()
    frequent_itemsets()
    risk_config()
