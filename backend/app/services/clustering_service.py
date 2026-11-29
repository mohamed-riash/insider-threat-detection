from functools import lru_cache

import numpy as np
import pandas as pd

from app.core.config import CLUSTERING_FEATURES, FEATURE_LABELS
from app.services import data_service
from app.services.common import NotFoundError, level_distribution, paginate, records

PCA_POINTS_PER_CLUSTER = 400
PCA_SEED = 42

MEMBER_COLUMNS = {
    "user_id": "user_id",
    "date": "date",
    "daily_risk_score": "risk_score",
    "risk_level": "risk_level",
    "is_anomaly": "is_anomaly",
    "login_count": "login_count",
    "usb_connect_count": "usb_connect_count",
    "file_copy_count": "file_copy_count",
    "email_count": "email_count",
}

MEMBER_SORT_COLUMNS = {
    "date": "date",
    "risk_score": "daily_risk_score",
    "user_id": "user_id",
}


@lru_cache(maxsize=1)
def _profiles() -> tuple[pd.DataFrame, pd.DataFrame]:
    """Mean feature values per cluster, raw and standardised across clusters (as in notebook 05)."""
    days = data_service.user_days()
    raw = days.groupby("cluster_id")[CLUSTERING_FEATURES].mean().sort_index()
    spread = raw.std(ddof=0).replace(0, 1)
    scaled = (raw - raw.mean()) / spread
    return raw, scaled


def _lower(label: str) -> str:
    return label.lower().replace("usb", "USB")


def _describe(cluster_id: int) -> tuple[str, list[dict]]:
    _, scaled = _profiles()
    row = scaled.loc[cluster_id].sort_values(ascending=False)
    traits = [
        {"feature": feature, "label": FEATURE_LABELS[feature], "z_score": float(value)}
        for feature, value in row.items()
        if abs(value) >= 0.75
    ]
    high = [_lower(trait["label"]) for trait in traits if trait["z_score"] > 0][:3]
    low = [_lower(trait["label"]) for trait in traits if trait["z_score"] < 0][:2]
    if not high and not low:
        return "Close to the average across all features.", traits
    parts = []
    if high:
        parts.append("Higher " + ", ".join(high))
    if low:
        parts.append(("lower " if parts else "Lower ") + ", ".join(low))
    return " and ".join(parts) + " than other clusters.", traits


@lru_cache(maxsize=1)
def _cluster_stats() -> pd.DataFrame:
    days = data_service.user_days()
    stats = (
        days.groupby("cluster_id")
        .agg(
            user_days=("user_id", "size"),
            users=("user_id", "nunique"),
            average_risk=("daily_risk_score", "mean"),
            anomaly_days=("is_anomaly", "sum"),
            high_critical_days=("risk_level", lambda levels: int(levels.isin(["High", "Critical"]).sum())),
            average_behavior_deviation=("behavior_deviation_score", "mean"),
        )
        .reset_index()
        .sort_values("cluster_id")
    )
    stats["share_percent"] = stats["user_days"] / len(days) * 100
    stats["anomaly_rate_percent"] = stats["anomaly_days"] / stats["user_days"] * 100
    return stats


@lru_cache(maxsize=1)
def _pca() -> dict:
    days = data_service.user_days()
    values = days[CLUSTERING_FEATURES].to_numpy(dtype=float)
    std = values.std(axis=0)
    std[std == 0] = 1
    scaled = (values - values.mean(axis=0)) / std

    covariance = np.cov(scaled, rowvar=False)
    eigenvalues, eigenvectors = np.linalg.eigh(covariance)
    order = np.argsort(eigenvalues)[::-1]
    eigenvalues, eigenvectors = eigenvalues[order], eigenvectors[:, order]
    components = eigenvectors[:, :2]
    # Fix the sign so the projection is stable between runs.
    components *= np.sign(components[np.abs(components).argmax(axis=0), range(2)])
    projected = scaled @ components

    rng = np.random.default_rng(PCA_SEED)
    clusters = days["cluster_id"].to_numpy()
    sample_index = []
    for cluster in np.unique(clusters):
        members = np.flatnonzero(clusters == cluster)
        take = min(PCA_POINTS_PER_CLUSTER, len(members))
        sample_index.extend(rng.choice(members, size=take, replace=False))
    sample_index = np.sort(np.array(sample_index))

    points = pd.DataFrame(
        {
            "user_id": days["user_id"].astype(str).to_numpy()[sample_index],
            "date": days["date"].to_numpy()[sample_index],
            "cluster_id": clusters[sample_index],
            "pc1": projected[sample_index, 0],
            "pc2": projected[sample_index, 1],
            "is_anomaly": days["is_anomaly"].to_numpy()[sample_index],
        }
    )
    centroids = (
        pd.DataFrame({"cluster_id": clusters, "pc1": projected[:, 0], "pc2": projected[:, 1]})
        .groupby("cluster_id")
        .mean()
        .reset_index()
    )
    explained = eigenvalues / eigenvalues.sum()
    return {
        "explained_variance": [float(explained[0]), float(explained[1])],
        "points_per_cluster": PCA_POINTS_PER_CLUSTER,
        "points": records(points, ["user_id", "date", "cluster_id", "pc1", "pc2", "is_anomaly"]),
        "centroids": records(centroids, ["cluster_id", "pc1", "pc2"]),
        "loadings": [
            {
                "feature": feature,
                "label": FEATURE_LABELS[feature],
                "pc1": float(components[i, 0]),
                "pc2": float(components[i, 1]),
            }
            for i, feature in enumerate(CLUSTERING_FEATURES)
        ],
    }


def _summary_rows() -> list[dict]:
    rows = records(
        _cluster_stats(),
        [
            "cluster_id",
            "user_days",
            "users",
            "share_percent",
            "average_risk",
            "anomaly_days",
            "anomaly_rate_percent",
            "high_critical_days",
            "average_behavior_deviation",
        ],
    )
    for row in rows:
        row["description"], row["traits"] = _describe(row["cluster_id"])
    return rows


def clusters_overview() -> dict:
    raw, scaled = _profiles()
    return {
        "evaluation": data_service.clustering_evaluation(),
        "features": [{"feature": feature, "label": FEATURE_LABELS[feature]} for feature in CLUSTERING_FEATURES],
        "clusters": _summary_rows(),
        "profiles": [
            {
                "cluster_id": int(cluster),
                "means": [float(raw.loc[cluster, feature]) for feature in CLUSTERING_FEATURES],
                "z_scores": [float(scaled.loc[cluster, feature]) for feature in CLUSTERING_FEATURES],
            }
            for cluster in raw.index
        ],
        "pca": _pca(),
    }


def _check_cluster(cluster_id: int) -> None:
    if cluster_id not in set(_cluster_stats()["cluster_id"]):
        raise NotFoundError(f"Cluster {cluster_id} does not exist.")


def cluster_detail(cluster_id: int, top_users_limit: int) -> dict:
    _check_cluster(cluster_id)
    days = data_service.user_days()
    members = days[days["cluster_id"] == cluster_id]
    raw, _ = _profiles()
    overall = days[CLUSTERING_FEATURES].mean()
    summary = next(row for row in _summary_rows() if row["cluster_id"] == cluster_id)

    users = data_service.users().set_index("user_id")
    top = (
        members.groupby("user_id", observed=True)
        .agg(days=("date", "size"), anomaly_days=("is_anomaly", "sum"))
        .reset_index()
    )
    top = top.sort_values(["days", "user_id"], ascending=[False, True]).head(top_users_limit)
    top["user_id"] = top["user_id"].astype(str)
    top["risk_level"] = top["user_id"].map(users["user_risk_level"]).astype(str)
    top["risk_score"] = top["user_id"].map(users["user_risk_score"])

    return {
        **summary,
        "features": [
            {
                "feature": feature,
                "label": FEATURE_LABELS[feature],
                "cluster_mean": float(raw.loc[cluster_id, feature]),
                "overall_mean": float(overall[feature]),
            }
            for feature in CLUSTERING_FEATURES
        ],
        "level_distribution": level_distribution(members["risk_level"]),
        "top_users": records(top, ["user_id", "days", "anomaly_days", "risk_level", "risk_score"]),
    }


def cluster_members(
    cluster_id: int,
    page: int,
    page_size: int,
    search: str | None = None,
    anomalies_only: bool = False,
    sort_by: str = "risk_score",
    sort_dir: str = "desc",
) -> dict:
    _check_cluster(cluster_id)
    days = data_service.user_days()
    frame = days[days["cluster_id"] == cluster_id]
    if search:
        frame = frame[frame["user_id"].astype(str).str.contains(search.strip().upper(), regex=False)]
    if anomalies_only:
        frame = frame[frame["is_anomaly"]]
    frame = frame.sort_values(MEMBER_SORT_COLUMNS[sort_by], ascending=sort_dir == "asc", kind="stable")
    page_frame, pagination = paginate(frame, page, page_size)
    return {"cluster_id": cluster_id, "items": records(page_frame, MEMBER_COLUMNS), "pagination": pagination}


def warm_up() -> None:
    _profiles()
    _cluster_stats()
    _pca()
