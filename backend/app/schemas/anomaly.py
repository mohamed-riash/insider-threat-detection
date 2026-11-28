from datetime import date

from pydantic import BaseModel

from app.schemas.common import Pagination, Period, RiskLevel


class AnomalyKpis(BaseModel):
    total_user_days: int
    anomaly_days: int
    normal_days: int
    anomaly_rate_percent: float
    users_with_anomalies: int
    anomalies_not_high_risk: int
    decision_boundary: float | None


class ScoreBin(BaseModel):
    bin_start: float
    bin_end: float
    normal: int
    anomaly: int


class AnomalyTimelinePoint(BaseModel):
    date: date
    user_days: int
    anomaly_days: int
    anomaly_rate_percent: float


class AnomalyByLevel(BaseModel):
    risk_level: RiskLevel
    normal: int
    anomaly: int


class AnomalyByCluster(BaseModel):
    cluster_id: int
    user_days: int
    anomaly_days: int
    anomaly_rate_percent: float


class AnomalousUser(BaseModel):
    user_id: str
    anomaly_days: int
    observed_days: int
    anomaly_rate_percent: float
    lowest_score: float
    risk_level: RiskLevel
    risk_score: float


class AnomalySummaryResponse(BaseModel):
    period: Period
    kpis: AnomalyKpis
    histogram: list[ScoreBin]
    timeline: list[AnomalyTimelinePoint]
    by_risk_level: list[AnomalyByLevel]
    by_cluster: list[AnomalyByCluster]
    top_users: list[AnomalousUser]


class AnomalyRecord(BaseModel):
    user_id: str
    date: date
    anomaly_score: float
    severity: float
    risk_score: float
    risk_level: RiskLevel
    cluster_id: int
    top_pattern: str | None


class AnomalyListResponse(BaseModel):
    items: list[AnomalyRecord]
    pagination: Pagination
