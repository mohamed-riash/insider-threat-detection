"""Ground truth for CERT r4.2: which users are insiders and on which days.

The labels are used only to evaluate the unsupervised outputs. No model,
threshold or feature is fitted on them.
"""

from __future__ import annotations

import pandas as pd

from insider_threat import config


def load_insiders() -> pd.DataFrame:
    """One row per r4.2 insider: user, scenario, start and end of the incident."""
    cleaned = config.CLEANED_DIR / "insiders_clean.csv"
    raw = config.RAW_DIR / "insiders.csv"
    path = cleaned if cleaned.exists() else raw
    if not path.exists():
        raise FileNotFoundError(f"Neither {cleaned} nor {raw} exists; the evaluation needs the r4.2 insider list.")
    insiders = pd.read_csv(path, dtype={"dataset": str})
    insiders = insiders[insiders["dataset"].str.strip() == config.DATASET_RELEASE].copy()
    for column in ("start", "end"):
        insiders[column] = pd.to_datetime(insiders[column], format="mixed").dt.normalize()
    insiders["scenario"] = insiders["scenario"].astype(int)
    return insiders[["user", "scenario", "start", "end"]].reset_index(drop=True)


def label_days(days: pd.DataFrame, insiders: pd.DataFrame) -> pd.Series:
    """True for user-days that fall inside that user's incident window."""
    window = insiders.set_index("user")[["start", "end"]]
    start = days["user"].map(window["start"])
    end = days["user"].map(window["end"])
    return (days["date_only"] >= start) & (days["date_only"] <= end)
