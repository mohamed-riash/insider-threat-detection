"""Isolation Forest anomaly detection (notebooks/06_anomaly_detection.ipynb).

`anomaly_score` is scikit-learn's `decision_function`: negative values are the
days the model labels as anomalies (`prediction == -1`), and lower means more
unusual. It uses the 17 features chosen in the notebook (everything except
`unique_files_copied`, which duplicates `file_copy_count`).
"""

from __future__ import annotations

import joblib
import pandas as pd
from sklearn.ensemble import IsolationForest

from insider_threat import config
from insider_threat.io import read_features, write_csv


def fit(features: pd.DataFrame) -> IsolationForest:
    model = IsolationForest(
        n_estimators=config.ANOMALY_N_ESTIMATORS,
        contamination=config.ANOMALY_CONTAMINATION,
        random_state=config.RANDOM_STATE,
        n_jobs=-1,
    )
    return model.fit(features[config.ANOMALY_FEATURES])


def run(features: pd.DataFrame | None = None) -> pd.DataFrame:
    features = read_features() if features is None else features
    model = fit(features)
    values = features[config.ANOMALY_FEATURES]
    results = features[config.KEYS].assign(
        prediction=model.predict(values),
        anomaly_score=model.decision_function(values),
    )
    write_csv(results, config.ANOMALY_RESULTS_FILE)
    config.MODELS_DIR.mkdir(exist_ok=True)
    joblib.dump(model, config.MODELS_DIR / "isolation_forest.joblib")
    return results
