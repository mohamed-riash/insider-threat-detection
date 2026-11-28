from datetime import datetime

from pydantic import BaseModel

from app.schemas.anomaly import AnomalousUser, AnomalyKpis
from app.schemas.association import EvidenceStats, Rule, RuleCounts
from app.schemas.clustering import ClusteringEvaluation
from app.schemas.common import LevelCount, Period, RiskAlert, UserRiskRow
from app.schemas.risk import RiskKpis


class ReportRisk(BaseModel):
    kpis: RiskKpis
    user_distribution: list[LevelCount]
    day_distribution: list[LevelCount]
    thresholds: dict[str, list[float]]


class ReportAnomalies(BaseModel):
    kpis: AnomalyKpis
    top_users: list[AnomalousUser]


class ReportCluster(BaseModel):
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


class ReportAssociation(BaseModel):
    counts: RuleCounts
    evidence: EvidenceStats
    top_rules: list[Rule]


class ReportSummaryResponse(BaseModel):
    generated_at: datetime
    period: Period
    risk: ReportRisk
    top_users: list[UserRiskRow]
    top_days: list[RiskAlert]
    anomalies: ReportAnomalies
    clusters: list[ReportCluster]
    clustering_evaluation: ClusteringEvaluation | None
    association: ReportAssociation
    methodology: dict
