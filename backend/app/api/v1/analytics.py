from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.dependencies import DateRange, date_range
from app.schemas.analytics import ActivityResponse
from app.services import analytics_service

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/activity", response_model=ActivityResponse)
def get_activity(period: Annotated[DateRange, Depends(date_range)]):
    return analytics_service.activity(period.start, period.end)
