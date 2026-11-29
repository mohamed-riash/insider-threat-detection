"""Join the features with the three model outputs (notebooks/08_integration.ipynb)."""

from __future__ import annotations

import pandas as pd

from insider_threat import config
from insider_threat.io import assert_unique_keys, read_features, read_user_days, write_csv

ASSOCIATION_COLUMNS = [
    "assoc_active_risk_items",
    "assoc_pattern_count",
    "assoc_max_lift",
    "assoc_top_pattern",
    "assoc_top_rule_id",
    "assoc_evidence_score",
    "assoc_pattern_flag",
    "assoc_user_flag_rate",
]


def integrate(
    features: pd.DataFrame, anomaly: pd.DataFrame, clustering: pd.DataFrame, association: pd.DataFrame
) -> pd.DataFrame:
    parts = {
        "anomaly": anomaly[config.KEYS + ["prediction", "anomaly_score"]],
        "clustering": clustering[config.KEYS + ["cluster"]],
        "association": association[config.KEYS + ASSOCIATION_COLUMNS],
    }
    assert_unique_keys(features, "features")
    feature_keys = pd.MultiIndex.from_frame(features[config.KEYS])
    integrated = features
    for name, part in parts.items():
        assert_unique_keys(part, name)
        keys = pd.MultiIndex.from_frame(part[config.KEYS])
        if len(keys) != len(feature_keys) or not keys.sort_values().equals(feature_keys.sort_values()):
            raise ValueError(f"The {name} results do not cover exactly the same user-days as the features.")
        integrated = integrated.merge(part, on=config.KEYS, how="left", validate="one_to_one")

    required = ["prediction", "anomaly_score", "cluster", *ASSOCIATION_COLUMNS]
    required.remove("assoc_top_pattern")
    required.remove("assoc_top_rule_id")
    if integrated[required].isna().any().any():
        raise ValueError("Some model outputs are missing after integration.")
    return integrated


def run(features: pd.DataFrame | None = None) -> pd.DataFrame:
    hint = "Run the model stages first."
    integrated = integrate(
        read_features() if features is None else features,
        read_user_days(config.ANOMALY_RESULTS_FILE, hint),
        read_user_days(config.CLUSTERING_RESULTS_FILE, hint),
        read_user_days(
            config.ASSOCIATION_EVIDENCE_FILE, hint, dtype={"assoc_top_pattern": str, "assoc_top_rule_id": str}
        ),
    )
    write_csv(integrated, config.INTEGRATED_FILE)
    return integrated
