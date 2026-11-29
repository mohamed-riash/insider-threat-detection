from datetime import date

from pydantic import BaseModel

from app.schemas.common import RiskLevel


class TopK(BaseModel):
    k: int
    hits: int
    precision: float
    recall: float


class LevelInsiders(BaseModel):
    risk_level: RiskLevel
    users: int
    insiders: int


class FlagStats(BaseModel):
    flagged: int
    true_positives: int
    precision: float
    recall: float


class ComponentAuc(BaseModel):
    component: str
    roc_auc: float


class UserLevel(BaseModel):
    positives: int
    total: int
    base_rate: float
    roc_auc: float
    average_precision: float
    at_k: list[TopK]
    by_risk_level: list[LevelInsiders]


class DayLevel(BaseModel):
    positives: int
    total: int
    base_rate: float
    roc_auc: float
    average_precision: float
    components: list[ComponentAuc]
    isolation_forest_flags: FlagStats
    high_or_critical_days: FlagStats


class AggregationMethod(BaseModel):
    method: str
    roc_auc: float
    average_precision: float
    insiders_in_top_50: int


class ScenarioResult(BaseModel):
    scenario: int
    description: str
    insiders: int
    median_rank: float
    best_rank: int
    in_top_50: int
    in_top_100: int
    high_or_critical: int
    peak_in_incident: int
    peak_near_incident: int
    incident_days: int
    incident_day_auc: float


class InsiderResult(BaseModel):
    user_id: str
    scenario: int
    start: date
    end: date
    rank: int
    risk_score: float
    risk_level: RiskLevel
    peak_date: date
    peak_in_incident: bool
    peak_days_from_incident: int
    best_incident_day_score: float | None


class EvaluationResponse(BaseModel):
    dataset: str
    insiders: int
    users: int
    user_days: int
    incident_days: int
    note: str
    user_level: UserLevel
    day_level: DayLevel
    aggregation_comparison: list[AggregationMethod]
    by_scenario: list[ScenarioResult]
    insider_ranking: list[InsiderResult]
