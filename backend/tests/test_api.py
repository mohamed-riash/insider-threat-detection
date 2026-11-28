"""API tests against the committed analysis results.

Run from the backend folder:  python -m pytest
"""
import csv
import io
from collections import Counter

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.core import config
from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="module")
def daily():
    return pd.read_csv(config.DAILY_RISK_FILE, usecols=["user", "date_only", "prediction", "risk_level", "cluster"])


@pytest.fixture(scope="module")
def users():
    return pd.read_csv(config.USER_RISK_FILE)


def get(client, url, status=200, **params):
    response = client.get(url, params=params)
    assert response.status_code == status, response.text
    return response.json()


def test_health(client, daily):
    body = get(client, "/api/v1/health")
    assert body["status"] == "healthy"
    assert body["dataset_start_date"] == daily["date_only"].min()
    assert body["dataset_end_date"] == daily["date_only"].max()


def test_overview_matches_results(client, daily, users):
    body = get(client, "/api/v1/dashboard/overview")
    kpis = body["kpis"]
    assert kpis["total_user_days"] == len(daily)
    assert kpis["total_users"] == daily["user"].nunique()
    assert kpis["anomaly_days"] == int((daily["prediction"] == -1).sum())
    assert kpis["high_risk_days"] == int((daily["risk_level"] == "High").sum())
    assert kpis["critical_risk_days"] == int((daily["risk_level"] == "Critical").sum())
    assert kpis["critical_risk_users"] == int((users["user_risk_level"] == "Critical").sum())
    assert sum(item["user_day_count"] for item in body["risk_distribution"]) == len(daily)
    assert len(body["timeline"]) == daily["date_only"].nunique()
    assert all(alert["risk_level"] in ("High", "Critical") for alert in body["recent_alerts"])


def test_period_filter(client, daily):
    body = get(client, "/api/v1/dashboard/overview", start_date="2011-04-18", end_date="2011-05-17")
    in_range = daily[daily["date_only"].between("2011-04-18", "2011-05-17")]
    assert body["kpis"]["total_user_days"] == len(in_range)
    assert body["period"]["start_date"] == "2011-04-18"


@pytest.mark.parametrize(
    "params",
    [
        {"start_date": "2011-05-01", "end_date": "2011-04-01"},
        {"start_date": "2015-01-01"},
        {"start_date": "not-a-date"},
    ],
)
def test_invalid_period(client, params):
    body = get(client, "/api/v1/dashboard/overview", status=422, **params)
    assert "detail" in body


def test_risk_summary(client, users):
    body = get(client, "/api/v1/risk/summary")
    assert body["kpis"]["assessed_users"] == len(users)
    assert sum(item["count"] for item in body["user_distribution"]) == len(users)
    assert sum(item["users"] for item in body["score_histogram"]) == len(users)
    assert body["thresholds"]["High"] == [50, 75]


def test_risk_users_filters_and_sorting(client, users):
    body = get(client, "/api/v1/risk/users", risk_level=["High", "Critical"], page_size=200)
    expected = users[users["user_risk_level"].isin(["High", "Critical"])]
    assert body["pagination"]["total"] == len(expected)
    scores = [item["risk_score"] for item in body["items"]]
    assert scores == sorted(scores, reverse=True)

    body = get(client, "/api/v1/risk/users", search="dlm", page_size=50)
    assert body["items"] and all("DLM" in item["user_id"] for item in body["items"])

    body = get(client, "/api/v1/risk/users", score_source="historical", page_size=1)
    assert body["pagination"]["total"] == int((users["score_source"] == "historical").sum())


def test_users_list_paginates(client, users):
    first = get(client, "/api/v1/users", page=1, page_size=10)
    second = get(client, "/api/v1/users", page=2, page_size=10)
    assert first["pagination"]["total"] == len(users)
    assert {item["user_id"] for item in first["items"]}.isdisjoint(item["user_id"] for item in second["items"])


def test_user_profile_timeline_and_evidence(client, daily):
    profile = get(client, "/api/v1/users/DLM0051")
    user_days = daily[daily["user"] == "DLM0051"]
    assert profile["observed_days"] == len(user_days)
    assert profile["kpis"]["anomaly_days"] == int((user_days["prediction"] == -1).sum())
    assert round(sum(item["weight"] for item in profile["components"]), 6) == 1

    timeline = get(client, "/api/v1/users/dlm0051/timeline")
    assert len(timeline["items"]) == len(user_days)

    day = timeline["items"][0]["date"]
    evidence = get(client, "/api/v1/users/DLM0051/evidence", date=day)
    contribution = sum(item["weighted_contribution"] for item in evidence["components"])
    assert contribution == pytest.approx(evidence["risk_score"], abs=1e-6)
    assert len(evidence["features"]) == len(config.BEHAVIOR_FEATURES)


def test_user_errors(client):
    get(client, "/api/v1/users/ZZZ9999", status=404)
    get(client, "/api/v1/users/bad-id", status=422)
    get(client, "/api/v1/users/DLM0051/evidence", status=404, date="2009-01-01")


def test_anomalies(client, daily):
    summary = get(client, "/api/v1/anomalies/summary")
    anomalies = int((daily["prediction"] == -1).sum())
    assert summary["kpis"]["anomaly_days"] == anomalies
    assert sum(item["anomaly"] for item in summary["histogram"]) == anomalies
    assert sum(item["normal"] + item["anomaly"] for item in summary["histogram"]) == len(daily)
    assert sum(item["anomaly"] for item in summary["by_risk_level"]) == anomalies

    listing = get(client, "/api/v1/anomalies", page_size=50)
    assert listing["pagination"]["total"] == anomalies
    scores = [item["anomaly_score"] for item in listing["items"]]
    assert scores == sorted(scores)


def test_clusters(client, daily):
    body = get(client, "/api/v1/clusters")
    counts = Counter(daily["cluster"])
    assert {row["cluster_id"]: row["user_days"] for row in body["clusters"]} == dict(counts)
    assert body["evaluation"]["selected_k"] == len(counts)
    assert len(body["profiles"]) == len(counts)
    assert sum(body["pca"]["explained_variance"]) < 1

    detail = get(client, "/api/v1/clusters/3")
    assert detail["user_days"] == counts[3]
    members = get(client, "/api/v1/clusters/3/members", page_size=20)
    assert members["pagination"]["total"] == counts[3]
    get(client, "/api/v1/clusters/99", status=404)


def test_association(client):
    rules = pd.read_csv(config.RULES_ALL_FILE)
    distinct = pd.read_csv(config.RULES_DISTINCT_FILE)

    summary = get(client, "/api/v1/association/summary")
    assert summary["counts"]["all_rules"] == len(rules)
    assert summary["counts"]["distinct_rules"] == len(distinct)

    listing = get(client, "/api/v1/association/rules", rule_set="distinct", page_size=50)
    by_id = {item["rule_id"]: item for item in listing["items"]}
    for row in distinct.itertuples():
        assert by_id[row.rule_id]["theme"] == row.theme
        assert by_id[row.rule_id]["strength"] == row.strength

    strong = get(client, "/api/v1/association/rules", rule_set="all", min_lift=5, page_size=200)
    assert strong["pagination"]["total"] == int((rules["lift"] >= 5).sum())

    pattern_id = summary["pattern_days"][0]["rule_id"]
    detail = get(client, f"/api/v1/association/rules/{pattern_id}")
    assert detail["evidence_available"] and detail["matching_days"] == summary["pattern_days"][0]["days"]
    get(client, "/api/v1/association/rules/R99999", status=404)


def test_analytics(client, daily):
    body = get(client, "/api/v1/analytics/activity")
    assert body["total_user_days"] == len(daily)
    assert len(body["daily"]) == daily["date_only"].nunique()
    assert sum(row["user_days"] for row in body["weekday_profile"]) == len(daily)
    assert body["hourly"] is not None and len(body["hourly"]["by_hour"]) == 24


def test_report_and_export(client, users):
    report = get(client, "/api/v1/reports/summary")
    assert report["risk"]["kpis"]["assessed_users"] == len(users)

    response = client.get("/api/v1/reports/export", params={"dataset": "users", "risk_level": "Critical"})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    rows = list(csv.DictReader(io.StringIO(response.text)))
    assert len(rows) == int((users["user_risk_level"] == "Critical").sum())
    assert all(row["risk_level"] == "Critical" for row in rows)

    for dataset in ("daily", "anomalies", "clusters", "rules"):
        response = client.get("/api/v1/reports/export", params={"dataset": dataset, "start_date": "2011-05-01"})
        assert response.status_code == 200, dataset
    assert client.get("/api/v1/reports/export", params={"dataset": "secrets"}).status_code == 422


def test_radar(client, users):
    body = get(client, "/api/v1/risk/radar")
    assert len(body["items"]) == len(users)
    by_id = {item["user_id"]: item for item in body["items"]}
    top = users.sort_values("user_risk_score").iloc[-1]
    assert by_id[top["user"]]["risk_score"] == pytest.approx(top["user_risk_score"])
    assert by_id[top["user"]]["risk_level"] == top["user_risk_level"]
