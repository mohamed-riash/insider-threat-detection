from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query

from app.core.dependencies import DateRange, PageParams, RiskLevelParam, SearchParam, date_range, page_params
from app.schemas.risk import RadarResponse, RiskDistributionResponse, RiskSummaryResponse, UserListResponse
from app.services import risk_service

router = APIRouter(tags=["risk"])

UserSort = Literal[
    "risk_score",
    "user_id",
    "anomaly_days",
    "high_risk_days",
    "critical_risk_days",
    "cluster_id",
    "last_assessment",
    "average_daily_risk",
    "maximum_daily_risk",
]


@router.get("/risk/summary", response_model=RiskSummaryResponse)
def get_risk_summary(period: Annotated[DateRange, Depends(date_range)]):
    return risk_service.risk_summary(period.start, period.end)


@router.get("/risk/radar", response_model=RadarResponse)
def get_risk_radar():
    return risk_service.radar()


@router.get("/risk/distribution", response_model=RiskDistributionResponse)
def get_risk_distribution(period: Annotated[DateRange, Depends(date_range)]):
    summary = risk_service.risk_summary(period.start, period.end)
    return {key: summary[key] for key in ("period", "user_distribution", "day_distribution")}


def _list_users(
    paging: PageParams,
    risk_level: list[RiskLevelParam] | None,
    search: str | None,
    score_source: str | None,
    cluster_id: int | None,
    sort_by: str,
    sort_dir: str,
):
    return risk_service.list_users(
        paging.page,
        paging.page_size,
        risk_levels=risk_level,
        search=search,
        score_source=score_source,
        cluster_id=cluster_id,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )


@router.get("/risk/users", response_model=UserListResponse)
def get_risk_users(
    paging: Annotated[PageParams, Depends(page_params)],
    risk_level: Annotated[list[RiskLevelParam] | None, Query()] = None,
    search: SearchParam = None,
    score_source: Annotated[Literal["recent", "historical"] | None, Query()] = None,
    cluster_id: Annotated[int | None, Query(ge=0)] = None,
    sort_by: UserSort = "risk_score",
    sort_dir: Literal["asc", "desc"] = "desc",
):
    return _list_users(paging, risk_level, search, score_source, cluster_id, sort_by, sort_dir)


@router.get("/users", response_model=UserListResponse, tags=["users"])
def get_users(
    paging: Annotated[PageParams, Depends(page_params)],
    risk_level: Annotated[list[RiskLevelParam] | None, Query()] = None,
    search: SearchParam = None,
    score_source: Annotated[Literal["recent", "historical"] | None, Query()] = None,
    cluster_id: Annotated[int | None, Query(ge=0)] = None,
    sort_by: UserSort = "user_id",
    sort_dir: Literal["asc", "desc"] = "asc",
):
    return _list_users(paging, risk_level, search, score_source, cluster_id, sort_by, sort_dir)
