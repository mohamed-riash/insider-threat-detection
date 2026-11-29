"""K-Means clustering of user-day behaviour (notebooks/05_clustering.ipynb).

Writes the cluster of every user-day and the elbow / silhouette evaluation the
dashboard draws. The evaluation used to be scraped from the notebook's printed
output; it is now saved directly from the run.
"""

from __future__ import annotations

import logging

import joblib
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import StandardScaler

from insider_threat import config
from insider_threat.io import read_features, write_csv, write_json

logger = logging.getLogger(__name__)


def silhouette_sample(n_rows: int) -> np.ndarray:
    """The same fixed sample notebook 05 used, so the scores are comparable."""
    np.random.seed(config.RANDOM_STATE)
    return np.random.choice(n_rows, size=min(config.SILHOUETTE_SAMPLE_SIZE, n_rows), replace=False)


def evaluate_k(scaled: np.ndarray, sample: np.ndarray) -> list[dict]:
    scores = []
    for k in config.CLUSTER_K_RANGE:
        model = KMeans(n_clusters=k, random_state=config.RANDOM_STATE, n_init=config.CLUSTER_N_INIT).fit(scaled)
        silhouette = silhouette_score(scaled[sample], model.predict(scaled[sample]))
        logger.info("K=%d inertia=%.0f silhouette=%.4f", k, model.inertia_, silhouette)
        scores.append({"k": k, "inertia": round(float(model.inertia_), 2), "silhouette": round(float(silhouette), 4)})
    return scores


def fit(features: pd.DataFrame) -> Pipeline:
    model = make_pipeline(
        StandardScaler(),
        KMeans(n_clusters=config.CLUSTER_K, random_state=config.RANDOM_STATE, n_init=config.CLUSTER_N_INIT),
    )
    return model.fit(features[config.MODEL_FEATURES])


def run(features: pd.DataFrame | None = None, evaluate: bool = True) -> pd.DataFrame:
    features = read_features() if features is None else features
    model = fit(features)
    labels = model.predict(features[config.MODEL_FEATURES])

    results = features[config.KEYS].assign(cluster=labels)
    write_csv(results, config.CLUSTERING_RESULTS_FILE)
    config.MODELS_DIR.mkdir(exist_ok=True)
    joblib.dump(model, config.MODELS_DIR / "kmeans.joblib")

    if evaluate:
        scaled = model[0].transform(features[config.MODEL_FEATURES])
        sample = silhouette_sample(len(scaled))
        final_silhouette = silhouette_score(scaled[sample], labels[sample])
        write_json(
            {
                "source": "python -m insider_threat run --stage clustering",
                "algorithm": (
                    f"KMeans (random_state={config.RANDOM_STATE}, n_init={config.CLUSTER_N_INIT}) "
                    f"on {len(config.MODEL_FEATURES)} standardised daily features"
                ),
                "features": config.MODEL_FEATURES,
                "selected_k": config.CLUSTER_K,
                "final_silhouette": round(float(final_silhouette), 4),
                "silhouette_sample_size": len(sample),
                "scores": evaluate_k(scaled, sample),
            },
            config.CLUSTERING_EVALUATION_FILE,
        )
    return results
