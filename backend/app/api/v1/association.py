from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Query

from app.core.dependencies import DateRange, PageParams, date_range, page_params
from app.schemas.association import (
    AssociationSummaryResponse,
    ItemsetListResponse,
    RuleDetailResponse,
    RuleListResponse,
)
from app.services import association_service

router = APIRouter(prefix="/association", tags=["association"])

Theme = Literal["USB / files", "Email", "Login"]
Strength = Literal["Strong", "Moderate", "Weak"]


@router.get("/summary", response_model=AssociationSummaryResponse)
def get_association_summary(period: Annotated[DateRange, Depends(date_range)]):
    return association_service.association_summary(period.start, period.end)


@router.get("/rules", response_model=RuleListResponse)
def get_rules(
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[
        int, Query(ge=1, le=2000, description="Up to 2000 so charts can draw every matching rule")
    ] = 25,
    rule_set: Literal["all", "filtered", "distinct", "top", "scoring"] = "filtered",
    min_support: Annotated[float, Query(ge=0, le=1)] = 0.0,
    min_confidence: Annotated[float, Query(ge=0, le=1)] = 0.0,
    min_lift: Annotated[float, Query(ge=0)] = 0.0,
    theme: Annotated[list[Theme] | None, Query()] = None,
    strength: Annotated[list[Strength] | None, Query()] = None,
    search: Annotated[str | None, Query(max_length=60, description="Item name contained in the rule")] = None,
    exclude_structural: bool = False,
    sort_by: Literal["lift", "support", "confidence", "leverage", "itemset_size"] = "lift",
    sort_dir: Literal["asc", "desc"] = "desc",
):
    return association_service.list_rules(
        page,
        page_size,
        rule_set=rule_set,
        min_support=min_support,
        min_confidence=min_confidence,
        min_lift=min_lift,
        themes=theme,
        strengths=strength,
        search=search,
        exclude_structural=exclude_structural,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )


@router.get("/rules/{rule_id}", response_model=RuleDetailResponse)
def get_rule(
    rule_id: Annotated[str, Path(pattern=r"^R\d{5}$")],
    period: Annotated[DateRange, Depends(date_range)],
    paging: Annotated[PageParams, Depends(page_params)],
):
    return association_service.rule_detail(rule_id, period.start, period.end, paging.page, paging.page_size)


@router.get("/itemsets", response_model=ItemsetListResponse)
def get_itemsets(
    paging: Annotated[PageParams, Depends(page_params)],
    size: Annotated[int | None, Query(ge=1, le=4)] = None,
    search: Annotated[str | None, Query(max_length=60)] = None,
):
    return association_service.list_itemsets(paging.page, paging.page_size, size, search)
