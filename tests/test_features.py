import pandas as pd

from insider_threat import config
from insider_threat.features.engineering import (
    add_time_flags,
    aggregate_logon,
    external_recipient_flags,
    merge_sources,
    validate,
)


def test_external_recipient_detection():
    emails = pd.DataFrame(
        {
            "to": ["a@dtaa.com", "a@dtaa.com;b@gmail.com", None, "x@DTAA.COM.", "x@dtaa.com"],
            "cc": [None, None, "c@yahoo.com", None, None],
            "bcc": [None, None, None, None, "spoof@dtaa.com.evil.org"],
        }
    )
    assert external_recipient_flags(emails).tolist() == [False, True, True, False, True]


def test_time_flags_use_business_hours_and_weekends():
    events = pd.DataFrame(
        {
            "user": ["U"] * 4,
            "date": pd.to_datetime(
                ["2010-01-04 07:59:59", "2010-01-04 08:00:00", "2010-01-04 18:00:00", "2010-01-09 12:00:00"]
            ),
        }
    )
    flagged = add_time_flags(events)
    assert flagged["after_hours"].tolist() == [True, False, True, False]
    assert flagged["is_weekend"].tolist() == [False, False, False, True]


def test_logon_aggregation_counts_only_logons():
    events = add_time_flags(
        pd.DataFrame(
            {
                "user": ["U", "U", "U"],
                "activity": ["Logon", "Logoff", "Logon"],
                "date": pd.to_datetime(["2010-01-04 07:00", "2010-01-04 17:00", "2010-01-04 09:00"]),
            }
        )
    )
    row = aggregate_logon(events).iloc[0]
    assert (row["login_count"], row["logoff_count"], row["after_hours_login"]) == (2, 1, 1)


def test_merge_fills_missing_sources_with_zero():
    day = pd.Timestamp("2010-01-04")
    half = len(config.ALL_FEATURES) // 2
    first = pd.DataFrame({"user": ["A"], "date_only": [day], **dict.fromkeys(config.ALL_FEATURES[:half], [1])})
    second = pd.DataFrame({"user": ["B"], "date_only": [day], **dict.fromkeys(config.ALL_FEATURES[half:], [2])})
    merged = merge_sources([first, second])
    assert len(merged) == 2
    assert merged[config.ALL_FEATURES].isna().sum().sum() == 0
    assert merged.set_index("user").loc["A", "email_count"] == 0


def test_validation_passes_on_consistent_features(features):
    assert all(validate(features).values())


def test_validation_catches_impossible_subcounts(features):
    broken = features.copy()
    broken.loc[0, "after_hours_login"] = broken.loc[0, "login_count"] + 1
    assert validate(broken)["after_hours_login <= login_count"] is False
