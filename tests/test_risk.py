import numpy as np
import pandas as pd
import pytest

from insider_threat import config
from insider_threat.evaluation.labels import label_days
from insider_threat.evaluation.metrics import ranking_metrics
from insider_threat.models import anomaly
from insider_threat.risk import deviation, scoring


@pytest.fixture
def integrated(features):
    model = anomaly.fit(features)
    values = features[config.ANOMALY_FEATURES]
    return features.assign(
        prediction=model.predict(values),
        anomaly_score=model.decision_function(values),
        cluster=0,
        assoc_active_risk_items=0,
        assoc_pattern_count=0,
        assoc_max_lift=0.0,
        assoc_top_pattern=None,
        assoc_top_rule_id=None,
        assoc_evidence_score=0.0,
        assoc_pattern_flag=0,
        assoc_user_flag_rate=0.0,
    )


def test_deviation_is_bounded_and_only_counts_increases(features):
    result = deviation.compute(features)
    for score in (result.personal_score, result.global_score, result.combined_score):
        assert score.between(0, 100).all()
    quiet = features.copy()
    quiet[config.MODEL_FEATURES] = 0
    assert deviation.compute(quiet).combined_score.eq(0).all()


def test_evidence_names_the_spiking_features(features):
    result = deviation.compute(features)
    text = deviation.top_evidence(features, result)
    spike = text[(features["user"] == "USR0003") & (features["usb_connect_count"] == 60)].iloc[0]
    assert "usb_connect_count (observed: 60" in spike or "file_copy_count (observed: 60" in spike
    assert spike.count(" | ") == config.EVIDENCE_TOP_FEATURES - 1


def test_anomaly_severity_keeps_magnitude():
    severity = scoring.anomaly_severity(pd.Series([0.30, 0.29, 0.28, -0.20]))
    assert severity.iloc[0] == 0 and severity.iloc[-1] == 100
    # Three ordinary days stay close together instead of being spread over 0-100 by rank.
    assert severity.iloc[:3].max() < 5


def test_risk_levels_cover_the_whole_range():
    levels = scoring.risk_level(pd.Series([0, 24.99, 25, 50, 74.99, 75, 100]))
    assert levels.tolist() == ["Low", "Low", "Moderate", "High", "High", "Critical", "Critical"]


def test_user_score_is_the_peak_day(integrated):
    daily, _ = scoring.score_days(integrated)
    users, recent_start, recent_end = scoring.summarize_users(daily)
    peaks = daily.groupby("user")["daily_risk_score"].max()
    assert np.allclose(users.set_index("user")["user_risk_score"], peaks)
    assert (recent_end - recent_start).days == config.RECENT_WINDOW_DAYS - 1
    spiking = users.set_index("user").loc["USR0003"]
    assert spiking["user_risk_score"] == users["user_risk_score"].max()
    assert spiking["peak_date"] == pd.Timestamp("2010-01-09")


def test_recent_window_does_not_hide_an_older_spike(integrated):
    daily, _ = scoring.score_days(integrated)
    users = scoring.summarize_users(daily)[0].set_index("user")
    spiking = users.loc["USR0003"]
    # The spike is outside the last 30 days, but the user score still reflects it.
    assert spiking["historical_user_risk_score"] > spiking["recent_user_risk_score"]
    assert spiking["user_risk_score"] == spiking["historical_user_risk_score"]


def test_incident_days_are_labelled_inclusively():
    days = pd.DataFrame(
        {
            "user": ["A", "A", "A", "B"],
            "date_only": pd.to_datetime(["2010-01-01", "2010-01-02", "2010-01-04", "2010-01-02"]),
        }
    )
    insiders = pd.DataFrame({"user": ["A"], "start": [pd.Timestamp("2010-01-02")], "end": [pd.Timestamp("2010-01-04")]})
    assert label_days(days, insiders).tolist() == [False, True, True, False]


def test_ranking_metrics():
    labels = pd.Series([True, False, True, False])
    metrics = ranking_metrics(labels, pd.Series([0.9, 0.8, 0.7, 0.1]), [1, 2])
    assert metrics["roc_auc"] == pytest.approx(0.75)
    assert metrics["at_k"]["1"] == {"hits": 1, "precision": 1.0, "recall": 0.5}
    assert metrics["at_k"]["2"]["precision"] == 0.5
