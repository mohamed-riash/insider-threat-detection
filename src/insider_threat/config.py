"""Paths, feature lists and every tunable parameter of the pipeline.

Each value here used to live inside a notebook. Keeping them in one module
means the notebooks, the pipeline and the reports describe the same run.
"""

from __future__ import annotations

import os
from pathlib import Path

# --------------------------------------------------------------------------
# Paths
# --------------------------------------------------------------------------

PROJECT_ROOT = Path(os.getenv("ITD_PROJECT_ROOT") or Path(__file__).resolve().parents[2])

DATA_DIR = PROJECT_ROOT / "data"
RAW_DIR = DATA_DIR / "raw"
CLEANED_DIR = DATA_DIR / "cleaned"
FEATURES_DIR = DATA_DIR / "features"
MODELS_DIR = PROJECT_ROOT / "models"
RESULTS_DIR = PROJECT_ROOT / "results"
REPORTS_DIR = PROJECT_ROOT / "reports"

FEATURES_FILE = FEATURES_DIR / "user_daily_features.csv"
FEATURE_DICTIONARY_FILE = REPORTS_DIR / "feature_dictionary.csv"
VALIDATION_REPORT_FILE = REPORTS_DIR / "validation_quality_report.md"

CLUSTERING_DIR = RESULTS_DIR / "clustering"
ANOMALY_DIR = RESULTS_DIR / "anomaly"
ASSOCIATION_DIR = RESULTS_DIR / "association"
RISK_DIR = RESULTS_DIR / "risk"
EVALUATION_DIR = RESULTS_DIR / "evaluation"
ANALYTICS_DIR = RESULTS_DIR / "analytics"

CLUSTERING_RESULTS_FILE = CLUSTERING_DIR / "clustering_results.csv"
CLUSTERING_EVALUATION_FILE = CLUSTERING_DIR / "clustering_evaluation.json"
ANOMALY_RESULTS_FILE = ANOMALY_DIR / "anomaly_detection_all_results.csv"
ASSOCIATION_EVIDENCE_FILE = ASSOCIATION_DIR / "association_user_day_evidence.csv"
INTEGRATED_FILE = RISK_DIR / "integrated_user_day_results.csv"
DAILY_RISK_FILE = RISK_DIR / "daily_risk_assessment.csv"
USER_RISK_FILE = RISK_DIR / "user_risk_summary.csv"
RISK_FACTORS_FILE = RISK_DIR / "risk_contributing_factors.csv"
RISK_CONFIG_FILE = RISK_DIR / "risk_assessment_config.json"
EVALUATION_SUMMARY_FILE = EVALUATION_DIR / "evaluation_summary.json"
EVALUATION_SCENARIOS_FILE = EVALUATION_DIR / "evaluation_by_scenario.csv"
EVALUATION_INSIDERS_FILE = EVALUATION_DIR / "insider_ranking.csv"
HOURLY_ACTIVITY_FILE = ANALYTICS_DIR / "hourly_activity.csv"

KEYS = ["user", "date_only"]

# --------------------------------------------------------------------------
# Dataset (CERT r4.2)
# --------------------------------------------------------------------------

DATASET_RELEASE = "4.2"
INTERNAL_EMAIL_DOMAIN = "dtaa.com"
BUSINESS_HOURS = (8, 18)  # [08:00, 18:00) is treated as working time
TIMESTAMP_FORMAT = "%Y-%m-%d %H:%M:%S"

# --------------------------------------------------------------------------
# Features (one row per user per day)
# --------------------------------------------------------------------------

ALL_FEATURES = [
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

# usb_disconnect_count mirrors usb_connect_count and unique_files_copied equals
# file_copy_count on almost every day (see notebooks 05 and 06). K-Means and the
# deviation score are distance-like, so they leave both copies out.
MODEL_FEATURES = [feature for feature in ALL_FEATURES if feature not in {"usb_disconnect_count", "unique_files_copied"}]

# Isolation Forest keeps usb_disconnect_count, as designed in notebook 06. Dropping
# it was tried and lowered the incident-day ROC AUC from 0.79 to 0.75 (see
# reports/evaluation_report.md), so the original feature set stays.
ANOMALY_FEATURES = [feature for feature in ALL_FEATURES if feature != "unique_files_copied"]

FEATURE_GROUPS = {
    "login": ["login_count", "logoff_count", "after_hours_login", "weekend_login"],
    "usb": ["usb_connect_count", "usb_after_hours", "usb_weekend_count"],
    "file": ["file_copy_count", "file_after_hours", "file_weekend_count"],
    "email": [
        "email_count",
        "total_email_size",
        "total_attachments",
        "external_email_count",
        "email_after_hours",
        "email_weekend_count",
    ],
}

RANDOM_STATE = 42

# --------------------------------------------------------------------------
# Clustering (K-Means)
# --------------------------------------------------------------------------

CLUSTER_K_RANGE = range(2, 13)
CLUSTER_K = 8
CLUSTER_N_INIT = 10
SILHOUETTE_SAMPLE_SIZE = 3000

# --------------------------------------------------------------------------
# Anomaly detection (Isolation Forest)
# --------------------------------------------------------------------------

ANOMALY_N_ESTIMATORS = 100
ANOMALY_CONTAMINATION = 0.01

# --------------------------------------------------------------------------
# Association rules (Apriori)
# --------------------------------------------------------------------------

ASSOCIATION = {
    "min_support": 0.005,
    "max_len": 4,
    "min_conf_generate": 0.30,
    "min_conf_filter": 0.50,
    "min_lift_filter": 1.20,
    "high_candidate_quantiles": [0.90, 0.95, 0.97, 0.99],
    "max_high_support": 0.10,
    "max_item_support": 0.80,
    "near_structural_conf": 0.95,
    "evidence_max_support": 0.10,
    "evidence_min_lift": 3.0,
    "top_n": 4,
    "redundancy_margin": 0.10,
    "max_per_theme": 4,
    "strong_lift": 5.0,
    "moderate_lift": 2.0,
}

# --------------------------------------------------------------------------
# Behavioural deviation
# --------------------------------------------------------------------------

DEVIATION_Z_CAP = 6.0
DEVIATION_PERSONAL_WEIGHT = 0.60
DEVIATION_GLOBAL_WEIGHT = 0.40
EVIDENCE_TOP_FEATURES = 3

# --------------------------------------------------------------------------
# Hybrid risk score
# --------------------------------------------------------------------------

DAILY_SCORE_WEIGHTS = {
    "anomaly_severity": 0.40,
    "behavioral_deviation": 0.35,
    "association_evidence": 0.25,
}

RISK_LEVELS = ["Low", "Moderate", "High", "Critical"]
RISK_BINS = [0, 25, 50, 75, 100.0001]  # the last edge lets a score of exactly 100 be Critical
RECENT_WINDOW_DAYS = 30

# --------------------------------------------------------------------------
# Evaluation
# --------------------------------------------------------------------------

EVALUATION_TOP_K = [10, 20, 50, 100]
