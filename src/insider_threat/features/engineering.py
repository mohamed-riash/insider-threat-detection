"""Turn the cleaned event logs into one behavioural profile per user per day.

Ported from notebooks/04_feature_engineering.ipynb. The only behavioural change
is speed: external recipients are detected with vectorised string operations
instead of a row-by-row `apply`, with the same regular expression and rule.
"""

from __future__ import annotations

import logging

import pandas as pd

from insider_threat import config
from insider_threat.io import assert_unique_keys, require, write_csv

logger = logging.getLogger(__name__)

HINT = "Run the 'clean' stage (or notebooks/02_data_cleaning.ipynb) first."

# Same address pattern as the notebook; the capture group is the domain.
ADDRESS = r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@([A-Za-z0-9.-]+)"

SOURCES = {
    "logon": ("logon_clean.csv", ["id", "date", "user", "activity"]),
    "device": ("device_clean.csv", ["id", "date", "user", "activity"]),
    "file": ("file_clean.csv", ["id", "date", "user", "filename"]),
    "email": ("email_clean.csv", ["id", "date", "user", "to", "cc", "bcc", "size", "attachments"]),
}

# Same text as the dictionary notebook 04 writes, so either one produces the same file.
FEATURE_DICTIONARY = [
    ("user", "User identifier for the aggregated day", "Copied from cleaned event logs", "String"),
    (
        "date_only",
        "Calendar date used for daily aggregation",
        "Normalized event timestamp to midnight for the same date",
        "Datetime",
    ),
    ("login_count", "Number of Logon events per user-day", "Count of activity == 'Logon'", "Integer"),
    ("logoff_count", "Number of Logoff events per user-day", "Count of activity == 'Logoff'", "Integer"),
    (
        "after_hours_login",
        "Logon events outside assumed business hours",
        "Logon events before 08:00 or at/after 18:00",
        "Integer",
    ),
    (
        "weekend_login",
        "Logon events on Saturday or Sunday",
        "Logon events where day of week is Saturday or Sunday",
        "Integer",
    ),
    ("usb_connect_count", "Number of removable-device Connect events", "Count of activity == 'Connect'", "Integer"),
    (
        "usb_disconnect_count",
        "Number of removable-device Disconnect events",
        "Count of activity == 'Disconnect'",
        "Integer",
    ),
    (
        "usb_after_hours",
        "USB Connect events outside assumed business hours",
        "Connect events before 08:00 or at/after 18:00",
        "Integer",
    ),
    ("usb_weekend_count", "USB Connect events on weekends", "Connect events on Saturday or Sunday", "Integer"),
    ("file_copy_count", "Number of file-copy event records", "Count of file event IDs per user-day", "Integer"),
    (
        "file_after_hours",
        "File-copy events outside assumed business hours",
        "Count of file events before 08:00 or at/after 18:00",
        "Integer",
    ),
    ("file_weekend_count", "File-copy events on weekends", "Count of file events on Saturday or Sunday", "Integer"),
    (
        "unique_files_copied",
        "Number of distinct filename values in file events",
        "Nunique of filename per user-day; distinct names are not guaranteed to be distinct physical files",
        "Integer",
    ),
    ("email_count", "Number of sent-email records per user-day", "Count of email IDs per user-day", "Integer"),
    (
        "total_email_size",
        "Sum of recorded email sizes in bytes",
        "Sum of size per user-day; this is email size, not attachment size",
        "Integer",
    ),
    ("total_attachments", "Sum of attachment counts across sent emails", "Sum of attachments per user-day", "Integer"),
    (
        "external_email_count",
        "Messages with at least one external recipient",
        "Count messages with an external address in To, Cc, or Bcc; domain comparison uses INTERNAL_DOMAIN",
        "Integer",
    ),
    (
        "email_after_hours",
        "Sent-email events outside assumed business hours",
        "Email events before 08:00 or at/after 18:00",
        "Integer",
    ),
    ("email_weekend_count", "Sent-email events on weekends", "Email events on Saturday or Sunday", "Integer"),
]


def load_events(name: str) -> pd.DataFrame:
    filename, columns = SOURCES[name]
    path = require(config.CLEANED_DIR / filename, HINT)
    logger.info("Reading %s", filename)
    frame = pd.read_csv(path, usecols=columns)
    frame["date"] = pd.to_datetime(frame["date"], format=config.TIMESTAMP_FORMAT)
    return add_time_flags(frame)


def add_time_flags(frame: pd.DataFrame) -> pd.DataFrame:
    start, end = config.BUSINESS_HOURS
    hour = frame["date"].dt.hour
    frame["date_only"] = frame["date"].dt.normalize()
    frame["is_weekend"] = frame["date"].dt.dayofweek >= 5
    frame["after_hours"] = (hour < start) | (hour >= end)
    if frame[["user", "date_only"]].isna().any().any():
        raise ValueError("Event log contains missing user/date keys.")
    return frame


def external_recipient_flags(frame: pd.DataFrame, internal_domain: str = config.INTERNAL_EMAIL_DOMAIN) -> pd.Series:
    """True for messages with at least one recipient outside the internal domain."""
    recipients = frame["to"].fillna("") + ";" + frame["cc"].fillna("") + ";" + frame["bcc"].fillna("")
    domains = recipients.str.findall(ADDRESS).explode().dropna()
    domains = domains.str.rstrip(".").str.lower()
    external = (domains != "") & (domains != internal_domain.lower())
    return external.groupby(level=0).any().reindex(frame.index, fill_value=False)


def aggregate_logon(frame: pd.DataFrame) -> pd.DataFrame:
    login = frame["activity"].eq("Logon")
    return (
        frame.assign(
            is_login=login,
            is_logoff=frame["activity"].eq("Logoff"),
            after_hours_login_flag=login & frame["after_hours"],
            weekend_login_flag=login & frame["is_weekend"],
        )
        .groupby(config.KEYS, as_index=False)
        .agg(
            login_count=("is_login", "sum"),
            logoff_count=("is_logoff", "sum"),
            after_hours_login=("after_hours_login_flag", "sum"),
            weekend_login=("weekend_login_flag", "sum"),
        )
    )


def aggregate_device(frame: pd.DataFrame) -> pd.DataFrame:
    connect = frame["activity"].eq("Connect")
    return (
        frame.assign(
            is_connect=connect,
            is_disconnect=frame["activity"].eq("Disconnect"),
            usb_after_hours_flag=connect & frame["after_hours"],
            usb_weekend_flag=connect & frame["is_weekend"],
        )
        .groupby(config.KEYS, as_index=False)
        .agg(
            usb_connect_count=("is_connect", "sum"),
            usb_disconnect_count=("is_disconnect", "sum"),
            usb_after_hours=("usb_after_hours_flag", "sum"),
            usb_weekend_count=("usb_weekend_flag", "sum"),
        )
    )


def aggregate_file(frame: pd.DataFrame) -> pd.DataFrame:
    return frame.groupby(config.KEYS, as_index=False).agg(
        file_copy_count=("id", "count"),
        file_after_hours=("after_hours", "sum"),
        file_weekend_count=("is_weekend", "sum"),
        unique_files_copied=("filename", "nunique"),
    )


def aggregate_email(frame: pd.DataFrame) -> pd.DataFrame:
    frame = frame.assign(
        has_external_recipient=external_recipient_flags(frame),
        size=pd.to_numeric(frame["size"], errors="coerce"),
        attachments=pd.to_numeric(frame["attachments"], errors="coerce"),
    )
    return frame.groupby(config.KEYS, as_index=False).agg(
        email_count=("id", "count"),
        total_email_size=("size", "sum"),
        total_attachments=("attachments", "sum"),
        external_email_count=("has_external_recipient", "sum"),
        email_after_hours=("after_hours", "sum"),
        email_weekend_count=("is_weekend", "sum"),
    )


def merge_sources(tables: list[pd.DataFrame]) -> pd.DataFrame:
    """Outer-join the per-source tables; a day with no events of a kind counts as zero."""
    for table in tables:
        assert_unique_keys(table, "aggregated source")
    merged = tables[0]
    for table in tables[1:]:
        merged = merged.merge(table, on=config.KEYS, how="outer", validate="one_to_one")
    merged[config.ALL_FEATURES] = merged[config.ALL_FEATURES].fillna(0).round().astype("int64")
    return merged[config.KEYS + config.ALL_FEATURES].sort_values(config.KEYS).reset_index(drop=True)


AGGREGATORS = {
    "logon": aggregate_logon,
    "device": aggregate_device,
    "file": aggregate_file,
    "email": aggregate_email,
}


def build_features() -> pd.DataFrame:
    tables = []
    for name, aggregate in AGGREGATORS.items():
        events = load_events(name)
        tables.append(aggregate(events))
        logger.info("Aggregated %s: %s user-days", name, f"{len(tables[-1]):,}")
        del events
    return merge_sources(tables)


SUBSET_CHECKS = [
    ("after_hours_login", "login_count"),
    ("weekend_login", "login_count"),
    ("usb_after_hours", "usb_connect_count"),
    ("usb_weekend_count", "usb_connect_count"),
    ("file_after_hours", "file_copy_count"),
    ("file_weekend_count", "file_copy_count"),
    ("external_email_count", "email_count"),
    ("email_after_hours", "email_count"),
    ("email_weekend_count", "email_count"),
]


def validate(features: pd.DataFrame) -> dict[str, bool]:
    """Quality checks that must pass before any model sees the data."""
    values = features[config.ALL_FEATURES]
    checks = {
        "One row per user-day": not features.duplicated(config.KEYS).any(),
        "No missing user/date keys": not features[config.KEYS].isna().any().any(),
        "No missing feature values": not values.isna().any().any(),
        "No negative feature values": not (values < 0).any().any(),
    }
    for part, total in SUBSET_CHECKS:
        checks[f"{part} <= {total}"] = bool((features[part] <= features[total]).all())
    return checks


def write_validation_report(features: pd.DataFrame, checks: dict[str, bool]) -> None:
    """Same format as notebook 04's report, so either one produces the same file."""
    values = features[config.ALL_FEATURES]
    start, end = config.BUSINESS_HOURS
    logical = {name: passed for name, passed in checks.items() if "<=" in name}
    lines = [
        "# Behavioral Dataset Validation & Quality Report",
        "",
        f"- **Dataset shape:** {features.shape}",
        f"- **Unique users:** {features['user'].nunique()}",
        f"- **Duplicate user-date keys:** {int(features.duplicated(config.KEYS).sum())}",
        f"- **Missing user/date key values:** {int(features[config.KEYS].isna().sum().sum())}",
        f"- **Missing feature values:** {int(values.isna().sum().sum())}",
        f"- **Negative numeric feature values:** {int((values < 0).sum().sum())}",
        "- **Non-integer count/total columns:** None",
        f"- **Assumed internal email domain:** {config.INTERNAL_EMAIL_DOMAIN}",
        f"- **Assumed business hours:** [{start:02d}:00, {end:02d}:00)",
        "",
        "## Logical feature checks",
        "",
        *[f"- {'PASS' if passed else 'FAIL'}: {name}" for name, passed in logical.items()],
        "",
        "## Validation status",
        "",
        "**PASSED:** All implemented quality checks passed. Review the assumptions above before modeling."
        if all(checks.values())
        else "**REVIEW REQUIRED:** At least one quality check failed. Inspect the aggregation and input data before modeling.",
        "",
    ]
    config.VALIDATION_REPORT_FILE.write_text("\n".join(lines), encoding="utf-8")


def run() -> pd.DataFrame:
    features = build_features()
    checks = validate(features)
    write_validation_report(features, checks)
    failed = [name for name, passed in checks.items() if not passed]
    if failed:
        raise ValueError(f"Feature validation failed: {failed}")
    write_csv(features, config.FEATURES_FILE)
    dictionary = pd.DataFrame(FEATURE_DICTIONARY, columns=["Feature", "Description", "Calculation Method", "Data Type"])
    if set(dictionary["Feature"]) != set(features.columns):
        raise ValueError("The feature dictionary does not match the feature table.")
    write_csv(dictionary, config.FEATURE_DICTIONARY_FILE)
    return features
