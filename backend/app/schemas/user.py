from datetime import date
from typing import Literal

from pydantic import BaseModel

from app.schemas.common import LevelCount, RiskLevel

Component = Literal["anomaly", "behavior", "association"]


class UserKpis(BaseModel):
    average_risk: float
    maximum_risk: float
    recent_risk: float | None
    historical_risk: float | None
    anomaly_days: int
    high_risk_days: int
    critical_risk_days: int
    pattern_days: int


class HistoricalVsRecent(BaseModel):
    """Peak and average daily score before and inside the recent window."""

    historical_score: float | None
    recent_score: float | None
    historical_average_daily: float | None
    recent_average_daily: float | None
    recent_window_start: date
    recent_window_end: date


class ComponentAverage(BaseModel):
    component: Component
    weight: float
    average_score: float
    weighted_contribution: float


class BehaviorComparison(BaseModel):
    feature: str
    label: str
    group: str
    user_mean: float
    population_mean: float


class ClusterDays(BaseModel):
    cluster_id: int
    days: int


class UserProfileResponse(BaseModel):
    user_id: str
    risk_score: float
    risk_level: RiskLevel
    peak_date: date
    cluster_id: int
    last_assessment: date
    first_seen: date
    observed_days: int
    kpis: UserKpis
    historical_vs_recent: HistoricalVsRecent
    components: list[ComponentAverage]
    behavior: list[BehaviorComparison]
    level_distribution: list[LevelCount]
    cluster_distribution: list[ClusterDays]


class UserDay(BaseModel):
    date: date
    risk_score: float
    risk_level: RiskLevel
    is_anomaly: bool
    anomaly_score: float
    cluster_id: int
    anomaly_component: float
    behavior_component: float
    association_component: float
    top_pattern: str | None


class UserTimelineResponse(BaseModel):
    user_id: str
    items: list[UserDay]


class DayComponent(BaseModel):
    component: Component
    weight: float
    score: float
    weighted_contribution: float


class TopDeviation(BaseModel):
    feature: str
    label: str
    observed: float
    deviation: float


class FeatureValue(BaseModel):
    feature: str
    label: str
    observed: float
    user_baseline: float


class RuleBrief(BaseModel):
    rule_id: str
    antecedent: str
    consequent: str
    itemset: str
    support: float
    confidence: float
    lift: float
    theme: str
    strength: str


class DayAssociation(BaseModel):
    active_risk_items: int
    pattern_count: int
    max_lift: float
    evidence_score: float
    top_pattern: str | None
    rule: RuleBrief | None
    user_flag_rate: float | None


class UserEvidenceResponse(BaseModel):
    user_id: str
    date: date
    risk_score: float
    risk_level: RiskLevel
    is_anomaly: bool
    anomaly_score: float
    cluster_id: int
    components: list[DayComponent]
    deviation: dict[str, float]
    top_deviations: list[TopDeviation]
    features: list[FeatureValue]
    association: DayAssociation
