from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query

from app.core.dependencies import DateRange, PageParams, RiskLevelParam, SearchParam, date_range, page_params
from app.schemas.anomaly import AnomalyListResponse, AnomalySummaryResponse
from app.services import anomaly_service

router = APIRouter(prefix="/anomalies", tags=["anomalies"])


@router.get("/summary", response_model=AnomalySummaryResponse)
def get_anomaly_summary(
    period: Annotated[DateRange, Depends(date_range)],
    top_users_limit: Annotated[int, Query(ge=1, le=100)] = 15,
):
    return anomaly_service.anomaly_summary(period.start, period.end, top_users_limit)


@router.get("", response_model=AnomalyListResponse)
def get_anomalies(
    period: Annotated[DateRange, Depends(date_range)],
    paging: Annotated[PageParams, Depends(page_params)],
    search: SearchParam = None,
    risk_level: Annotated[list[RiskLevelParam] | None, Query()] = None,
    cluster_id: Annotated[int | None, Query(ge=0)] = None,
    sort_by: Literal["anomaly_score", "date", "risk_score", "user_id"] = "anomaly_score",
    sort_dir: Literal["asc", "desc"] = "asc",
):
    return anomaly_service.list_anomalies(
        paging.page,
        paging.page_size,
        start=period.start,
        end=period.end,
        search=search,
        risk_levels=risk_level,
        cluster_id=cluster_id,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )
