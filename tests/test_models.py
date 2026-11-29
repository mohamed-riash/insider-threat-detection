import pandas as pd

from insider_threat import config
from insider_threat.models import anomaly, association, clustering


def test_model_features_drop_mirrored_columns():
    assert "usb_disconnect_count" not in config.MODEL_FEATURES
    assert "unique_files_copied" not in config.MODEL_FEATURES
    assert len(config.MODEL_FEATURES) == 16
    assert len(config.ANOMALY_FEATURES) == 17 and "unique_files_copied" not in config.ANOMALY_FEATURES


def test_isolation_forest_flags_the_spike(features):
    model = anomaly.fit(features)
    scores = pd.Series(model.decision_function(features[config.ANOMALY_FEATURES]), index=features.index)
    spike = features.index[(features["user"] == "USR0003") & (features["usb_connect_count"] == 60)][0]
    assert scores.idxmin() == spike


def test_kmeans_assigns_every_day(features, monkeypatch):
    monkeypatch.setattr(config, "CLUSTER_K", 3)
    model = clustering.fit(features)
    labels = model.predict(features[config.MODEL_FEATURES])
    assert len(labels) == len(features)
    assert set(labels) <= {0, 1, 2}


def test_high_items_respect_the_rarity_cap(features):
    items, thresholds = association.build_items(features)
    assert list(items.columns) == association.ITEM_ORDER
    chosen = thresholds.set_index("item")
    for name in association.HIGH_ITEMS:
        rare_enough = items[name].mean() <= config.ASSOCIATION["max_high_support"]
        # Either the item is rare enough, or the strictest candidate quantile was already reached.
        assert rare_enough or chosen.loc[name, "percentile_used"] == max(config.ASSOCIATION["high_candidate_quantiles"])


def test_rule_theme_and_strength():
    assert association.rule_theme("FILE_COPY + LOGIN_AFTER_HOURS") == "USB / files"
    assert association.rule_theme("EMAIL_WEEKEND + LOGIN_WEEKEND") == "Email"
    assert association.rule_theme("LOGIN_AFTER_HOURS + LOGIN_WEEKEND") == "Login"
    assert association.rule_strength(6) == "Strong"
    assert association.rule_strength(2.5) == "Moderate"
    assert association.rule_strength(1.3) == "Weak"


def test_day_evidence_scores_the_strongest_matching_pattern(features):
    items = pd.DataFrame({"A": [True, True, False], "B": [True, False, False], "C": [True, True, True]})
    for name in association.RISK_ITEMS:
        items[name] = False
    patterns = pd.DataFrame({"rule_id": ["R1", "R2"], "itemset": ["A + B", "A + C"], "lift": [8.0, 4.0]})
    evidence = association.day_evidence(features.head(3).reset_index(drop=True), items, patterns)
    assert evidence["assoc_top_rule_id"].tolist() == ["R1", "R2", ""]
    assert evidence["assoc_evidence_score"].tolist() == [1.0, 0.6667, 0.0]
    assert evidence["assoc_pattern_count"].tolist() == [2, 1, 0]
