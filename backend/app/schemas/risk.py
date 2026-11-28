from pydantic import BaseModel

from app.schemas.common import LevelCount, Pagination, Period, TimelinePoint, UserRiskRow


class RiskKpis(BaseModel):
    assessed_users: int
    average_user_score: float
    high_risk_users: int
    critical_risk_users: int
    historical_score_users: int
    users_with_flagged_days: int
    high_risk_days: int
    critical_risk_days: int
    average_daily_risk: float | None


class ScoreBin(BaseModel):
    bin_start: float
    bin_end: float
    users: int


class RiskSummaryResponse(BaseModel):
    period: Period
    kpis: RiskKpis
    user_distribution: list[LevelCount]
    day_distribution: list[LevelCount]
    score_histogram: list[ScoreBin]
    timeline: list[TimelinePoint]
    thresholds: dict[str, list[float]]


class RiskDistributionResponse(BaseModel):
    period: Period
    user_distribution: list[LevelCount]
    day_distribution: list[LevelCount]


class UserListResponse(BaseModel):
    items: list[UserRiskRow]
    pagination: Pagination
