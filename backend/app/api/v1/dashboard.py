from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.core.dependencies import DateRange, date_range
from app.schemas.dashboard import OverviewResponse
from app.services import dashboard_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/overview", response_model=OverviewResponse)
def get_overview(
    period: Annotated[DateRange, Depends(date_range)],
    alerts_limit: Annotated[int, Query(ge=1, le=50)] = 8,
    top_users_limit: Annotated[int, Query(ge=1, le=100)] = 10,
):
    return dashboard_service.build_overview(period.start, period.end, alerts_limit, top_users_limit)
