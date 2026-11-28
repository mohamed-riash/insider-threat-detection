from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Query

from app.core.dependencies import PageParams, SearchParam, page_params
from app.schemas.clustering import ClusterDetailResponse, ClusterMembersResponse, ClustersResponse
from app.services import clustering_service

router = APIRouter(prefix="/clusters", tags=["clustering"])

ClusterIdParam = Annotated[int, Path(ge=0)]


@router.get("", response_model=ClustersResponse)
def get_clusters():
    return clustering_service.clusters_overview()


@router.get("/{cluster_id}", response_model=ClusterDetailResponse)
def get_cluster(cluster_id: ClusterIdParam, top_users_limit: Annotated[int, Query(ge=1, le=100)] = 10):
    return clustering_service.cluster_detail(cluster_id, top_users_limit)


@router.get("/{cluster_id}/members", response_model=ClusterMembersResponse)
def get_cluster_members(
    cluster_id: ClusterIdParam,
    paging: Annotated[PageParams, Depends(page_params)],
    search: SearchParam = None,
    anomalies_only: bool = False,
    sort_by: Literal["risk_score", "date", "user_id"] = "risk_score",
    sort_dir: Literal["asc", "desc"] = "desc",
):
    return clustering_service.cluster_members(
        cluster_id,
        paging.page,
        paging.page_size,
        search=search,
        anomalies_only=anomalies_only,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )
