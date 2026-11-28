from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response

from app.core.dependencies import DateRange, RiskLevelParam, SearchParam, date_range
from app.schemas.report import ReportSummaryResponse
from app.services import report_service

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/summary", response_model=ReportSummaryResponse)
def get_report_summary(period: Annotated[DateRange, Depends(date_range)]):
    return report_service.report_summary(period.start, period.end)


@router.get("/export", response_class=Response, responses={200: {"content": {"text/csv": {}}}})
def export(
    dataset: Literal["users", "daily", "anomalies", "clusters", "rules"],
    period: Annotated[DateRange, Depends(date_range)],
    risk_level: Annotated[list[RiskLevelParam] | None, Query()] = None,
    search: SearchParam = None,
    score_source: Annotated[Literal["recent", "historical"] | None, Query()] = None,
    cluster_id: Annotated[int | None, Query(ge=0)] = None,
    rule_set: Literal["all", "filtered", "distinct", "top", "scoring"] | None = None,
    min_support: Annotated[float | None, Query(ge=0, le=1)] = None,
    min_confidence: Annotated[float | None, Query(ge=0, le=1)] = None,
    min_lift: Annotated[float | None, Query(ge=0)] = None,
    theme: Annotated[list[Literal["USB / files", "Email", "Login"]] | None, Query()] = None,
    strength: Annotated[list[Literal["Strong", "Moderate", "Weak"]] | None, Query()] = None,
    exclude_structural: bool = False,
):
    filters = {
        "risk_levels": risk_level,
        "search": search,
        "score_source": score_source,
        "cluster_id": cluster_id,
        "rule_set": rule_set,
        "min_support": min_support,
        "min_confidence": min_confidence,
        "min_lift": min_lift,
        "themes": theme,
        "strengths": strength,
        "exclude_structural": exclude_structural,
    }
    content, filename = report_service.export_csv(dataset, period.start, period.end, filters)
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
