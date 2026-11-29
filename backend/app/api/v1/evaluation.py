from fastapi import APIRouter

from app.schemas.evaluation import EvaluationResponse
from app.services import evaluation_service

router = APIRouter(prefix="/evaluation", tags=["evaluation"])


@router.get("", response_model=EvaluationResponse)
def get_evaluation():
    """How the risk scores rank the 70 known r4.2 insiders and their incident days."""
    return evaluation_service.evaluation()
