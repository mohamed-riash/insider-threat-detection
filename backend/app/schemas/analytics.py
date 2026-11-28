from datetime import date

from pydantic import BaseModel

from app.schemas.common import Period


class SourceStats(BaseModel):
    source: str
    events: float
    per_user_day: float
    active_day_share_percent: float
    after_hours_share_percent: float
    weekend_share_percent: float


class FeatureRef(BaseModel):
    feature: str
    label: str


class WeekdayProfile(BaseModel):
    weekday: str
    user_days: int
    logon_events: int
    usb_events: int
    file_events: int
    email_events: int


class WeekdayHours(BaseModel):
    weekday: str
    hours: list[int]


class HourlyActivity(BaseModel):
    scope: str
    by_hour: list[dict[str, int]]
    weekday_hour: list[WeekdayHours]


class HistogramBin(BaseModel):
    bin_start: int
    bin_end: int
    days: int


class FeatureDistribution(BaseModel):
    feature: str
    label: str
    active_days: int
    zero_days: int
    p99: float | None
    max: float | None
    bins: list[HistogramBin]


class FeatureSummary(BaseModel):
    feature: str
    label: str
    mean: float | None
    median: float | None
    p95: float | None
    max: float | None
    active_day_share_percent: float


class ActivityResponse(BaseModel):
    period: Period
    total_user_days: int
    sources: list[SourceStats]
    trend_features: list[FeatureRef]
    daily: list[dict[str, date | int | float]]
    weekday_profile: list[WeekdayProfile]
    hourly: HourlyActivity | None
    distributions: list[FeatureDistribution]
    feature_summary: list[FeatureSummary]
