import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from app.api.v1 import api_router
from app.core.config import API_VERSION, CORS_ORIGINS
from app.services import clustering_service, data_service
from app.services.common import InvalidPeriodError, NotFoundError

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(_: FastAPI):
    data_service.warm_up()
    clustering_service.warm_up()
    yield


app = FastAPI(
    title="Insider Threat Detection API",
    description="Backend API for Insider Threat Detection and Behavioral Analysis",
    version=API_VERSION,
    lifespan=lifespan,
)

app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)


@app.exception_handler(NotFoundError)
async def not_found(_: Request, error: NotFoundError):
    return JSONResponse(status_code=404, content={"detail": str(error)})


@app.exception_handler(InvalidPeriodError)
async def invalid_period(_: Request, error: InvalidPeriodError):
    return JSONResponse(status_code=422, content={"detail": str(error)})


app.include_router(api_router)


@app.get("/")
def root():
    return {"message": "Insider Threat Detection API", "status": "Running"}


@app.get("/api/health", include_in_schema=False)
def legacy_health():
    return {"status": "healthy", "service": "FastAPI Backend"}
