from pydantic import BaseModel

from app.schemas.common import Period, RiskAlert, RiskLevel, TimelinePoint, UserRiskSummary


class OverviewKpis(BaseModel):
    total_users: int
    total_user_days: int
    anomaly_days: int
    anomaly_rate_percent: float
    high_risk_days: int
    critical_risk_days: int
    average_daily_risk: float | None
    high_risk_users: int
    critical_risk_users: int
    assessed_users: int


class RiskDistributionItem(BaseModel):
    risk_level: RiskLevel
    user_day_count: int
    percentage: float


class OverviewResponse(BaseModel):
    period: Period
    kpis: OverviewKpis
    risk_distribution: list[RiskDistributionItem]
    timeline: list[TimelinePoint]
    recent_alerts: list[RiskAlert]
    top_risk_users: list[UserRiskSummary]
