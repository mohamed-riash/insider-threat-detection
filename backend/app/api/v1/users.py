from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query

from app.core.dependencies import DateRange, date_range
from app.schemas.user import UserEvidenceResponse, UserProfileResponse, UserTimelineResponse
from app.services import user_service

router = APIRouter(prefix="/users", tags=["users"])

UserIdParam = Annotated[str, Path(min_length=7, max_length=7, description="e.g. DLM0051")]


def _normalise(user_id: str) -> str:
    user_id = user_id.upper()
    if not user_service.is_valid_user_id(user_id):
        raise HTTPException(
            status_code=422, detail="User IDs have three letters followed by four digits, e.g. DLM0051."
        )
    return user_id


@router.get("/{user_id}", response_model=UserProfileResponse)
def get_user(user_id: UserIdParam):
    return user_service.user_profile(_normalise(user_id))


@router.get("/{user_id}/timeline", response_model=UserTimelineResponse)
def get_user_timeline(user_id: UserIdParam, period: Annotated[DateRange, Depends(date_range)]):
    return user_service.user_timeline(_normalise(user_id), period.start, period.end)


@router.get("/{user_id}/evidence", response_model=UserEvidenceResponse)
def get_user_evidence(user_id: UserIdParam, day: Annotated[date, Query(alias="date")]):
    return user_service.user_evidence(_normalise(user_id), day)
