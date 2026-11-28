from datetime import date
from typing import Literal

from pydantic import BaseModel

RiskLevel = Literal["Low", "Moderate", "High", "Critical"]
ScoreSource = Literal["recent", "historical"]
SortDirection = Literal["asc", "desc"]


class Period(BaseModel):
    start_date: date
    end_date: date
    dataset_start_date: date
    dataset_end_date: date


class Pagination(BaseModel):
    page: int
    page_size: int
    total: int
    pages: int


class LevelCount(BaseModel):
    risk_level: RiskLevel
    count: int
    percentage: float


class TimelinePoint(BaseModel):
    date: date
    user_day_count: int
    average_risk_score: float
    maximum_risk_score: float
    anomaly_days: int
    high_risk_days: int
    critical_risk_days: int


class RiskAlert(BaseModel):
    user_id: str
    date: date
    risk_score: float
    risk_level: RiskLevel
    is_anomaly: bool
    cluster_id: int
    top_pattern: str | None


class UserRiskSummary(BaseModel):
    user_id: str
    risk_score: float
    risk_level: RiskLevel
    score_source: ScoreSource
    anomaly_days: int
    high_risk_days: int
    critical_risk_days: int
    cluster_id: int
    last_assessment: date


class UserRiskRow(UserRiskSummary):
    historical_risk_score: float
    recent_risk_score: float | None
    average_daily_risk: float
    maximum_daily_risk: float
    observed_days: int
