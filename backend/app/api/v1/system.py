from fastapi import APIRouter

from app.core.config import API_VERSION
from app.services import data_service

router = APIRouter(tags=["system"])


@router.get("/health")
def health():
    first, last = data_service.dataset_bounds()
    return {
        "status": "healthy",
        "version": API_VERSION,
        "dataset_start_date": first.date(),
        "dataset_end_date": last.date(),
    }
