import os
from pathlib import Path

PROJECT_ROOT = Path(os.getenv("ITD_PROJECT_ROOT") or Path(__file__).resolve().parents[3])

# Gzipped copy of the files below, committed inside backend/ so a deploy whose root is backend/
# (Vercel) has its data. Rebuild it with `python scripts/bundle_results.py` after rerunning the pipeline.
BUNDLED_RESULTS_DIR = Path(__file__).resolve().parents[2] / "bundled_results"


def _results_dir() -> Path:
    if os.getenv("ITD_RESULTS_DIR"):
        return Path(os.environ["ITD_RESULTS_DIR"])
    full = PROJECT_ROOT / "results"
    return full if (full / "risk").is_dir() else BUNDLED_RESULTS_DIR


def _csv(path: Path) -> Path:
    """The CSV itself, or its .gz copy when only that exists (pandas reads both)."""
    gzipped = path.with_name(path.name + ".gz")
    return gzipped if not path.exists() and gzipped.exists() else path


RESULTS_DIR = _results_dir()
RISK_DIR = RESULTS_DIR / "risk"
CLUSTERING_DIR = RESULTS_DIR / "clustering"
ASSOCIATION_DIR = RESULTS_DIR / "association"
ANALYTICS_DIR = RESULTS_DIR / "analytics"
EVALUATION_DIR = RESULTS_DIR / "evaluation"

DAILY_RISK_FILE = _csv(RISK_DIR / "daily_risk_assessment.csv")
INTEGRATED_FILE = _csv(RISK_DIR / "integrated_user_day_results.csv")
RISK_FACTORS_FILE = _csv(RISK_DIR / "risk_contributing_factors.csv")
USER_RISK_FILE = _csv(RISK_DIR / "user_risk_summary.csv")
RISK_CONFIG_FILE = RISK_DIR / "risk_assessment_config.json"

CLUSTERING_EVALUATION_FILE = CLUSTERING_DIR / "clustering_evaluation.json"

RULES_ALL_FILE = _csv(ASSOCIATION_DIR / "association_rules_all.csv")
RULES_FILTERED_FILE = _csv(ASSOCIATION_DIR / "association_rules_filtered.csv")
RULES_DISTINCT_FILE = _csv(ASSOCIATION_DIR / "association_rules_distinct.csv")
RULES_TOP_FILE = _csv(ASSOCIATION_DIR / "association_rules_top.csv")
RULES_FUNNEL_FILE = _csv(ASSOCIATION_DIR / "association_rules_funnel.csv")
SCORING_PATTERNS_FILE = _csv(ASSOCIATION_DIR / "scoring_patterns.csv")
FREQUENT_ITEMSETS_FILE = _csv(ASSOCIATION_DIR / "frequent_itemsets.csv")

HOURLY_ACTIVITY_FILE = _csv(ANALYTICS_DIR / "hourly_activity.csv")

EVALUATION_SUMMARY_FILE = EVALUATION_DIR / "evaluation_summary.json"
EVALUATION_INSIDERS_FILE = _csv(EVALUATION_DIR / "insider_ranking.csv")

CORS_ORIGINS = [
    origin.strip()
    for origin in (os.getenv("ITD_CORS_ORIGINS") or "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if origin.strip()
]

RISK_LEVELS = ["Low", "Moderate", "High", "Critical"]

API_VERSION = "1.0.0"

# Daily behaviour features produced by the pipeline's 'features' stage.
BEHAVIOR_FEATURES = [
    "login_count",
    "logoff_count",
    "after_hours_login",
    "weekend_login",
    "usb_connect_count",
    "usb_disconnect_count",
    "usb_after_hours",
    "usb_weekend_count",
    "file_copy_count",
    "file_after_hours",
    "file_weekend_count",
    "unique_files_copied",
    "email_count",
    "total_email_size",
    "total_attachments",
    "external_email_count",
    "email_after_hours",
    "email_weekend_count",
]

# The 16 features every model uses (insider_threat.config.MODEL_FEATURES).
CLUSTERING_FEATURES = [
    "login_count",
    "logoff_count",
    "after_hours_login",
    "weekend_login",
    "usb_connect_count",
    "usb_after_hours",
    "usb_weekend_count",
    "file_copy_count",
    "file_after_hours",
    "file_weekend_count",
    "email_count",
    "total_email_size",
    "total_attachments",
    "external_email_count",
    "email_after_hours",
    "email_weekend_count",
]

FEATURE_GROUPS = {
    "login": ["login_count", "logoff_count", "after_hours_login", "weekend_login"],
    "usb": ["usb_connect_count", "usb_disconnect_count", "usb_after_hours", "usb_weekend_count"],
    "file": ["file_copy_count", "file_after_hours", "file_weekend_count", "unique_files_copied"],
    "email": [
        "email_count",
        "total_email_size",
        "total_attachments",
        "external_email_count",
        "email_after_hours",
        "email_weekend_count",
    ],
}

FEATURE_LABELS = {
    "login_count": "Logons",
    "logoff_count": "Logoffs",
    "after_hours_login": "After-hours logons",
    "weekend_login": "Weekend logons",
    "usb_connect_count": "USB connections",
    "usb_disconnect_count": "USB disconnections",
    "usb_after_hours": "After-hours USB",
    "usb_weekend_count": "Weekend USB",
    "file_copy_count": "Files copied",
    "file_after_hours": "After-hours file copies",
    "file_weekend_count": "Weekend file copies",
    "unique_files_copied": "Unique files copied",
    "email_count": "Emails sent",
    "total_email_size": "Email volume (bytes)",
    "total_attachments": "Attachments",
    "external_email_count": "External emails",
    "email_after_hours": "After-hours emails",
    "email_weekend_count": "Weekend emails",
}
