from datetime import date

from pydantic import BaseModel

from app.schemas.common import LevelCount, Pagination, RiskLevel


class KScore(BaseModel):
    k: int
    inertia: float
    silhouette: float


class ClusteringEvaluation(BaseModel):
    source: str
    algorithm: str
    selected_k: int
    final_silhouette: float
    silhouette_sample_size: int | None
    scores: list[KScore]


class FeatureRef(BaseModel):
    feature: str
    label: str


class Trait(BaseModel):
    feature: str
    label: str
    z_score: float


class ClusterSummary(BaseModel):
    cluster_id: int
    user_days: int
    users: int
    share_percent: float
    average_risk: float
    anomaly_days: int
    anomaly_rate_percent: float
    high_critical_days: int
    average_behavior_deviation: float
    description: str
    traits: list[Trait]


class ClusterProfile(BaseModel):
    cluster_id: int
    means: list[float]
    z_scores: list[float]


class PcaPoint(BaseModel):
    user_id: str
    date: date
    cluster_id: int
    pc1: float
    pc2: float
    is_anomaly: bool


class PcaCentroid(BaseModel):
    cluster_id: int
    pc1: float
    pc2: float


class PcaLoading(BaseModel):
    feature: str
    label: str
    pc1: float
    pc2: float


class PcaProjection(BaseModel):
    explained_variance: list[float]
    points_per_cluster: int
    points: list[PcaPoint]
    centroids: list[PcaCentroid]
    loadings: list[PcaLoading]


class ClustersResponse(BaseModel):
    evaluation: ClusteringEvaluation | None
    features: list[FeatureRef]
    clusters: list[ClusterSummary]
    profiles: list[ClusterProfile]
    pca: PcaProjection


class FeatureComparison(BaseModel):
    feature: str
    label: str
    cluster_mean: float
    overall_mean: float


class ClusterUser(BaseModel):
    user_id: str
    days: int
    anomaly_days: int
    risk_level: RiskLevel
    risk_score: float


class ClusterDetailResponse(ClusterSummary):
    features: list[FeatureComparison]
    level_distribution: list[LevelCount]
    top_users: list[ClusterUser]


class ClusterMember(BaseModel):
    user_id: str
    date: date
    risk_score: float
    risk_level: RiskLevel
    is_anomaly: bool
    login_count: int
    usb_connect_count: int
    file_copy_count: int
    email_count: int


class ClusterMembersResponse(BaseModel):
    cluster_id: int
    items: list[ClusterMember]
    pagination: Pagination
