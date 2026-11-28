from fastapi import APIRouter

from app.api.v1 import analytics, anomalies, association, clustering, dashboard, reports, risk, system, users

api_router = APIRouter(prefix="/api/v1")
for module in (system, dashboard, risk, users, anomalies, clustering, association, analytics, reports):
    api_router.include_router(module.router)
