from dataclasses import dataclass
from datetime import date
from typing import Annotated, Literal

from fastapi import HTTPException, Query

RiskLevelParam = Literal["Low", "Moderate", "High", "Critical"]


@dataclass
class DateRange:
    start: date | None
    end: date | None


def date_range(
    start_date: Annotated[date | None, Query(description="Inclusive, ISO 8601 (YYYY-MM-DD)")] = None,
    end_date: Annotated[date | None, Query(description="Inclusive, ISO 8601 (YYYY-MM-DD)")] = None,
) -> DateRange:
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status_code=422, detail="start_date must be on or before end_date.")
    return DateRange(start_date, end_date)


@dataclass
class PageParams:
    page: int
    page_size: int


def page_params(
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = 25,
) -> PageParams:
    return PageParams(page, page_size)


SearchParam = Annotated[str | None, Query(max_length=40, description="Case-insensitive match on the user ID")]
