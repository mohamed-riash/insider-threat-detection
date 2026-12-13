<div align="center">

# Insider Threat Detection & Behavioral Analysis

**Behavioural data mining on the CERT r4.2 insider threat dataset, with an investigation dashboard built in React.**

![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-K--Means%20%7C%20Isolation%20Forest-F7931E?logo=scikitlearn&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-API-009688?logo=fastapi&logoColor=white)

**[Live demo](https://insider-threat-detection-psi.vercel.app/)**

</div>

The system turns about 4.3 million logon, USB, file and email events into one behavioural profile per user per day.
It analyses those profiles with three unsupervised methods (K-Means, Isolation Forest and Apriori) plus a robust
deviation score, and combines the results into an explainable 0-100 risk score. Analysts explore the results in a
**React + TypeScript dashboard** served by a **FastAPI** backend.

> A high score means "look at this person's evidence first". It is not a probability and not proof of
> wrongdoing. See [Responsible use](#responsible-use).

![Dashboard overview](docs/screenshots/overview.png)

| User investigation | Model evaluation |
| --- | --- |
| ![User investigation](docs/screenshots/user-investigation.png) | ![Model evaluation](docs/screenshots/model-evaluation.png) |
| **Risk monitoring** | |
| ![Risk monitoring](docs/screenshots/risk-monitoring.png) | |

## Results

Every model is unsupervised. The 70 known insiders in CERT r4.2 are used **only** to measure how well the scores
rank people and days ([evaluation report](reports/evaluation_report.md)).

| Measure | Result | Random ranking |
| --- | ---: | ---: |
| User ranking ROC AUC | **0.89** | 0.50 |
| Insiders among the 50 highest-scoring users | **19 of 70** | about 3.5 |
| Insiders among the 100 highest-scoring users | **30 of 70** | 7 |
| Insiders rated High or Critical | **43 of 70** | |
| Incident-day ROC AUC (330,452 user-days) | **0.79** | 0.50 |

| Scenario (r4.2) | Insiders | Median rank of 1,000 | In top 100 |
| --- | ---: | ---: | ---: |
| 1. After-hours USB use and upload to wikileaks.org | 30 | 54 | 24 |
| 2. Job hunting, then copying data to a thumb drive | 30 | 202 | 2 |
| 3. Administrator plants a keylogger and sends a mass email | 10 | 184 | 4 |

## Architecture

```text
 CERT r4.2 raw logs (data/raw, not committed)
        │
        ▼
 clean ──► features ──┬──► clustering   (K-Means, K = 8)
                      ├──► anomaly      (Isolation Forest)
                      └──► association  (Apriori rules → day evidence)
                                 │
                                 ▼
                integrate ──► risk (behavioural deviation + hybrid score) ──► evaluate
                                 │
                                 ▼
                    results/  (CSV and JSON, committed through Git LFS)
                                 │
                                 ▼
                 FastAPI backend (/api/v1) ──► React dashboard
```

The pipeline in `src/insider_threat` is the single source of truth: one command rebuilds every file in
`results/`. The notebooks are the development record of each method, and the ones whose logic changed call the
same package functions.

## Repository structure

```text
insider-threat-detection/
├── src/insider_threat/          Analysis package (the reproducible pipeline)
│   ├── config.py                Paths, feature lists and every tunable parameter
│   ├── pipeline.py              Command-line entry point: python -m insider_threat
│   ├── data/cleaning.py         Validation and cleaning of the raw logs
│   ├── features/                User-day feature engineering, hourly activity profile
│   ├── models/                  clustering.py, anomaly.py, association.py
│   ├── risk/                    integration.py, deviation.py, scoring.py
│   └── evaluation/              Ground-truth labels and ranking metrics
├── tests/                       Unit tests for the package (synthetic data)
├── notebooks/                   01-12: one notebook per analysis step
├── backend/                     FastAPI service that serves results/
│   ├── app/                     api/v1, schemas, services, core
│   └── tests/                   API tests against the committed results
├── frontend/                    React 19 + TypeScript + Vite dashboard
│   └── src/                     pages/, components/, api/, hooks/, lib/, types/
├── results/                     Pipeline outputs read by the API (Git LFS)
│   ├── clustering/  anomaly/  association/  risk/  evaluation/  analytics/
├── reports/                     Methodology, EDA, evaluation and final reports
├── data/                        raw/, cleaned/, features/ (not committed, see data/README.md)
├── models/                      Fitted models (rebuilt by the pipeline, not committed)
├── .github/workflows/ci.yml     Lint and tests for the package, API and dashboard
├── pyproject.toml               Package metadata, dependencies, ruff and pytest settings
└── requirements.txt             Installs the package with its notebook and dev extras
```

## Getting started

### Prerequisites

* Python 3.11 or newer
* Node.js 20 or newer
* [Git LFS](https://git-lfs.com) (the result files are stored with it)

### 1. Clone and install

```bash
git lfs install
git clone https://github.com/mohamed-riash/insider-threat-detection.git
cd insider-threat-detection

python -m venv .venv
.venv\Scripts\activate          # Windows
# source .venv/bin/activate     # macOS / Linux

pip install -r requirements.txt
pip install -r backend/requirements.txt
```

### 2. Run the dashboard

The committed results are enough; the dataset is not needed for this step.

```bash
# Terminal 1: API on http://localhost:8000 (interactive docs at /docs)
cd backend
python -m uvicorn app.main:app --reload --port 8000

# Terminal 2: dashboard on http://localhost:5173
cd frontend
npm install
npm run dev
```

In development, Vite forwards `/api` requests to port 8000. Copy `backend/.env.example` and
`frontend/.env.example` to `.env` only when you need to change the defaults.

### 3. Rebuild the results from the dataset

Place the CERT r4.2 files in `data/raw/` (see [data/README.md](data/README.md)), then:

```bash
python -m insider_threat run --stage clean    # validate and clean the raw logs (a few minutes)
python -m insider_threat run                  # features → models → risk → evaluation (about 4 minutes)
```

| Command | What it does |
| --- | --- |
| `python -m insider_threat stages` | List the stages |
| `python -m insider_threat run --from risk` | Re-score without retraining the models |
| `python -m insider_threat run --stage evaluate` | Recompute only the evaluation |

| Stage | Output |
| --- | --- |
| `clean` | `data/cleaned/*_clean.csv`, cleaning and data quality reports |
| `features` | `data/features/user_daily_features.csv` (330,452 user-days × 18 features) |
| `activity` | `results/analytics/hourly_activity.csv` |
| `clustering` | `results/clustering/`: cluster per user-day, elbow and silhouette evaluation |
| `anomaly` | `results/anomaly/`: Isolation Forest prediction and score per user-day |
| `association` | `results/association/`: rule funnel, scoring patterns, evidence per user-day |
| `integrate` | `results/risk/integrated_user_day_results.csv` |
| `risk` | `results/risk/`: daily scores, user scores, contributing factors, configuration |
| `evaluate` | `results/evaluation/`: metrics overall, per scenario and per insider |

## Dashboard

The dashboard is a single-page **React 19** application written in **TypeScript** and built with Vite. It uses
Tailwind CSS for styling, TanStack Query for data fetching and TanStack Table for tables, Recharts for charts
(Plotly, loaded on demand, only for the PCA scatter and the cluster heatmap), and React Router.

| Page | What it shows |
| --- | --- |
| Overview | Headline figures, risk timeline, threat radar, recent High/Critical days, top users |
| Risk Monitoring | User ranking with filters, level distributions, score histogram, risk trend |
| User Investigation | One user day by day: score components, behaviour against baseline, evidence for each day |
| Anomaly Detection | Score distribution, anomaly timeline, anomalies by level and cluster, every flagged day |
| Behavioral Clustering | Elbow and silhouette curves, PCA projection, cluster profiles and members |
| Association Rules | Rule funnel, support against confidence, lift comparison, itemsets, matching days |
| Behavioral Analytics | Activity over time, by hour and weekday, feature distributions |
| Model Evaluation | How the scores rank the 70 known insiders, by scenario and by insider |
| Reports | A printable summary and CSV export of every dataset |

Filters live in the URL, so any view can be bookmarked or shared. Every table can be exported to CSV.

## Method in brief

| Step | Technique | Key choices |
| --- | --- | --- |
| Features | Daily aggregation | 18 counts; after-hours is outside 08:00-18:00; external means a domain other than `dtaa.com` |
| Clustering | K-Means on 16 standardised features | K = 8 by silhouette (0.330); used as context, not in the score |
| Anomalies | Isolation Forest | 1% contamination; the continuous score feeds the risk score |
| Patterns | Apriori, 19 items | 1,517 rules → 12 distinct → 19 rare, strong patterns used as day evidence |
| Deviation | Robust z-score (median and MAD) | Against the user's own history (60%) and all users (40%); increases only |
| Daily score | Weighted sum | 0.40 anomaly severity + 0.35 deviation + 0.25 association evidence |
| User score | Peak daily score | Short incidents stay visible; the peak day is where the review starts |

Details, and the reasons for each choice, are in [reports/methodology.md](reports/methodology.md).

## Quality checks

```bash
pytest                          # package unit tests (synthetic data, no dataset needed)
cd backend && python -m pytest  # API tests against the committed results
ruff check . && ruff format --check .
cd frontend && npm run lint && npm run build
```

GitHub Actions runs all of these on every push and pull request.

## Team

| Member | Responsibility | Main deliverables |
| --- | --- | --- |
| **Mohamed** | Data engineering, **React dashboard** and API | Data understanding and cleaning (notebooks 01-02, `data/cleaning.py`); the React + TypeScript dashboard (`frontend/`); the FastAPI backend (`backend/`) |
| **Esraa** | Exploratory data analysis | Notebook 03, [EDA report](reports/eda_report.md) |
| **Islam** | Feature engineering | Notebook 04, user-day features, feature dictionary, validation report |
| **Maraim** | Clustering | Notebook 05, K-Means model and evaluation, [clustering report](reports/clustering_report.md) |
| **Entsar** | Anomaly detection | Notebook 06, Isolation Forest results, [anomaly report](reports/anomaly_report.md) |
| **Asmaa** | Association rule mining | Notebook 07, rules and day evidence, [association report](reports/association_report.md) |
| **Doha** | Integration and risk assessment | Notebooks 08-10: integration, behavioural deviation, hybrid risk score |

## Responsible use

* Scores are heuristic indicators for prioritising review. They are not calibrated probabilities and must never be
  the sole basis for a decision about a person.
* CERT r4.2 is synthetic. Results describe how the method ranks this dataset's insiders, not how it would perform
  in a real organisation.
* The web-browsing log (`http.csv`), LDAP and psychometric data are not used. Scenario 1's key step, an upload to
  wikileaks.org, therefore cannot be seen directly.
* The personal baseline uses each user's whole history, which suits retrospective investigation. A live
  deployment would have to use only earlier days.

## Documentation

* [Final report](reports/final_report.md): the project in one document
* [Methodology](reports/methodology.md): every step and parameter
* [Evaluation](reports/evaluation_report.md): results against the known insiders
* [EDA](reports/eda_report.md), [cleaning](reports/cleaning_report.md), [clustering](reports/clustering_report.md),
  [anomaly](reports/anomaly_report.md), [association](reports/association_report.md) and
  [integration](reports/Integration_of_Analytical_Results.md) reports

## Dataset

This project uses the [CERT Insider Threat Test Dataset](https://kilthub.cmu.edu/articles/dataset/Insider_Threat_Test_Dataset/12841247),
release r4.2, from the Software Engineering Institute at Carnegie Mellon University. The dataset is not
redistributed here; obtain it from the source and follow its terms of use.

## License

Copyright (c) 2026 the project team. All rights reserved. The code is public for viewing and
evaluation only: it may not be used, copied, modified or redistributed without written permission.
See [LICENSE](LICENSE).
