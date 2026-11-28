<div align="center">

# 🛡️ Insider Threat Detection & Behavioral Analysis System

**A Behavioral Data Mining system for discovering unusual user activity, identifying behavioral patterns, and supporting evidence-based security investigation.**

![Python](https://img.shields.io/badge/Python-3.x-3776AB?logo=python&logoColor=white)
![Pandas](https://img.shields.io/badge/Data-Pandas%20%7C%20NumPy-150458)
![Scikit-learn](https://img.shields.io/badge/ML-Scikit--learn-F7931E?logo=scikitlearn&logoColor=white)
![React](https://img.shields.io/badge/Dashboard-React%20%7C%20FastAPI-22D3EE?logo=react&logoColor=white)
![Status](https://img.shields.io/badge/Status-In%20Development-orange)

</div>

---

## 📌 Overview

The **Insider Threat Detection & Behavioral Analysis System** is a data-mining project that analyzes user activity logs to identify unusual behavioral patterns and present analytical findings through an interactive dashboard.

Rather than labeling a person as malicious based on a single event, the system examines behavioral evidence, such as activity outside normal hours, unusual file activity, removable-device usage, and external communication—where the selected dataset provides the required information.

The project is intended to support investigation and analysis. A high behavioral-risk score is an indicator for review, **not proof of malicious intent or a probability that a person committed wrongdoing**.

## 🎯 Project Objectives

- Understand and preprocess the selected CERT Insider Threat Dataset release.
- Explore user activity through statistical analysis and visualizations.
- Transform raw event logs into daily user behavioral profiles.
- Group similar behavioral profiles using clustering.
- Identify unusual observations using anomaly detection.
- Discover frequently co-occurring activities using association rules.
- Combine analytical outputs into an explainable, project-defined behavioral risk score.
- Present findings in an interactive web dashboard (React + FastAPI).

## 🏗️ System Architecture

```text
                  CERT Insider Threat Dataset
                              │
                              ▼
                    Data Understanding
                              │
                              ▼
                  Cleaning & Preprocessing
                              │
                              ▼
                    Exploratory Data Analysis
                              │
                              ▼
                    Feature Engineering
                              │
                              ▼
                 User-Day Behavioral Dataset
                              │
             ┌────────────────┼────────────────┐
             ▼                ▼                ▼
         Clustering     Anomaly Detection   Association
          (K-Means)    (Isolation Forest)     Rules
             │                │             (Apriori)
             └────────────────┼────────────────┘
                              ▼
                       Risk Analysis
                              │
                              ▼
                     Results & Reports
                              │
                              ▼
             FastAPI  →  React Dashboard
```

The analysis modules share a common behavioral dataset and agreed output schemas so their results can be integrated consistently.

## 🧰 Technology Stack

| Area | Technology | Purpose |
|---|---|---|
| Programming | Python | Main project language |
| Data processing | Pandas, NumPy | Loading, cleaning, aggregation, and feature creation |
| Exploratory analysis | Matplotlib, Seaborn | Statistical charts and data exploration |
| Machine learning | Scikit-learn | Preprocessing, clustering, anomaly detection, and evaluation |
| Clustering | K-Means | Grouping similar behavioral profiles |
| Dimensionality reduction | PCA | Projecting feature data for visualization |
| Anomaly detection | Isolation Forest | Identifying unusual user-day observations |
| Association rule mining | mlxtend, Apriori | Discovering co-occurring behavioral activities |
| Dashboard | React, Vite, TypeScript, Tailwind CSS, Recharts, Plotly | Interactive presentation of analytical results |
| API | FastAPI, Pydantic | Serves the analysis results to the dashboard |
| Development | Jupyter Notebook, VS Code | Analysis and implementation |
| Version control | Git, GitHub | Collaboration and source control |

## 🔎 Analysis Modules

### 1. Data Understanding & Preprocessing

- Inspect the selected dataset release, files, columns, timestamps, and available labels.
- Examine missing values, duplicate records, inconsistent values, and data types.
- Document cleaning decisions instead of applying transformations blindly.
- Keep the raw source data unchanged.

### 2. Exploratory Data Analysis (EDA)

- Summarize users, events, and activity over time.
- Explore distributions and relationships between available activity types.
- Visualize trends and potential outliers.
- Record findings and limitations in an EDA report.

### 3. Feature Engineering

The planned analysis unit is a **User-Day Behavioral Profile**: one row per user per date. Raw events are aggregated into features where the chosen dataset supports them.

Potential features include:

- **Login behavior:** login counts, after-hours activity, weekend activity, and failed logins if available.
- **File behavior:** file activity counts and relevant copy/delete indicators if available.
- **Removable-device behavior:** device usage and related file activity if available.
- **Email behavior:** email counts, external recipients, and attachments if available.
- **Web behavior:** website activity and external-site indicators if available.
- **Session behavior:** session counts or duration when the available logs support reliable calculation.

The final feature list must be confirmed against the selected CERT release and its actual schema. Features must not be fabricated when the source data does not contain the required information.

### 4. Clustering — K-Means

- Scale appropriate numerical features.
- Compare candidate values of *K* using methods such as the Elbow Method and Silhouette Score.
- Inspect cluster profiles before assigning descriptive names.
- Use PCA to project data into two dimensions when useful for visualization.

A cluster represents similarity in the selected features; it does not automatically mean that its members are normal or malicious.

### 5. Anomaly Detection — Isolation Forest

- Fit an Isolation Forest model to the selected behavioral features.
- Produce anomaly-related scores and labels.
- Choose and document a thresholding strategy.
- Review detected observations using their underlying behavioral features.

An anomaly means that an observation differs from the model's learned patterns. It is not, by itself, evidence of an insider threat.

### 6. Association Rule Mining — Apriori

- Convert suitable behavioral records into transactions.
- Discover frequent itemsets and association rules.
- Report **support**, **confidence**, and **lift**.
- Interpret rules as co-occurrence patterns, not as proof of causation or malicious activity.

### 7. Risk Analysis

The project may combine anomaly evidence, selected behavioral indicators, and relevant association-rule evidence into a **project-defined score from 0 to 100**.

The scoring formula, feature contributions, thresholds, and weights must be documented and reviewed. The score is not a calibrated probability of maliciousness and must not be used as the sole basis for decisions about a person.

## 📊 Dashboard

| Page | Content |
|---|---|
| **Overview** | Summary metrics, activity timeline, risk distribution, recent alerts and top risk users |
| **Risk Monitoring** | User risk ranking with filters, level distributions, score histogram and trend |
| **User Investigation** | Per-user history, risk components, behaviour comparison and day-level evidence |
| **Anomaly Detection** | Score distribution, anomaly timeline, anomaly vs risk, and every flagged day |
| **Behavioral Clustering** | Elbow and silhouette curves, PCA projection, feature heatmap and cluster profiles |
| **Association Rules** | Rule funnel, support vs confidence, lift comparison, itemsets and matching days |
| **Behavioral Analytics** | Activity over time, hourly and weekday patterns, feature distributions |
| **Reports** | Printable summary report and CSV exports |

The dashboard displays only metrics and results generated by the pipeline.

## 📂 Project Structure

```text
insider-threat-detection/
├── data/
│   ├── raw/                 # Original dataset files (not committed)
│   ├── cleaned/             # Cleaned data files (not committed)
│   ├── processed/           # Other processed data
│   ├── features/             # User-Day behavioral features
│   └── README.md
├── notebooks/                # Exploratory analysis and experiments
├── src/
│   ├── preprocessing/        # Data loading and cleaning
│   ├── features/              # Feature engineering
│   ├── clustering/            # K-Means and cluster prediction
│   ├── anomaly/               # Isolation Forest and risk scoring
│   ├── association/           # Apriori and association rules
│   ├── evaluation/            # Evaluation utilities
│   └── pipeline.py            # Pipeline integration point
├── models/                    # Saved trained models (when applicable)
├── results/
│   ├── clustering/
│   ├── anomaly/
│   ├── association/
│   ├── analytics/
│   └── risk/
├── backend/                   # FastAPI service that serves the results
│   ├── app/                   # api/, schemas/, services/, core/
│   └── tests/
├── frontend/                  # React dashboard (Vite + TypeScript)
│   └── src/                   # pages/, components/, api/, lib/
├── scripts/                   # Small helpers that produce result files
├── reports/                   # Methodology, findings, and figures
├── tests/                     # Automated tests
├── main.py
├── requirements.txt
├── .gitignore
└── README.md
```

## ⚙️ Installation & Setup

### Prerequisites

- Python 3.x
- Git (recommended)
- The selected CERT dataset release, obtained and used according to its applicable terms

### 1. Clone the repository

```bash
git clone <https://github.com/mohamed-riash/insider-threat-detection.git>
cd insider-threat-detection
```

If you already have the project folder, open that folder in VS Code and continue with the next steps.

### 2. Create a virtual environment

```powershell
python -m venv .venv
```

### 3. Activate the environment (Windows PowerShell)

```powershell
.\.venv\Scripts\Activate.ps1
```

If PowerShell blocks activation, you can use a process-scoped policy change for the current terminal session:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

### 4. Install dependencies

```powershell
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

### 5. Add the dataset

Place the files from the selected CERT release in `data/raw/`. Record the exact release and document the available columns before implementing release-specific preprocessing.

**Do not commit raw, restricted, or large dataset files to GitHub.** Follow the dataset's applicable access and usage terms.

### 6. Run the data understanding and cleaning notebooks

1. `notebooks/01_data_understanding.ipynb`: inspects the raw files and writes the data dictionary to `reports/data_dictionary.xlsx`.
2. `notebooks/02_data_cleaning.ipynb`: cleans the data and writes `logon_clean.csv`, `device_clean.csv`, `file_clean.csv`, `email_clean.csv` and `insiders_clean.csv` to `data/cleaned/`.

The cleaning steps and results are documented in `reports/cleaning_report.md`. Each notebook takes a few minutes because `email.csv` is about 1.3 GB.

### 7. Launch the dashboard

The dashboard is a React app (`frontend/`) backed by a FastAPI service (`backend/`). The API reads the Risk Engine outputs in `results/risk/`, so run the analysis notebooks first or pull the committed results.

Start the API (port 8000):

```powershell
python -m pip install -r backend/requirements.txt
cd backend
python -m uvicorn app.main:app --reload --port 8000
```

In a second terminal, start the frontend (Node.js 20 or newer):

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. In development, Vite forwards `/api` requests to the API on port 8000. Interactive API docs are available at <http://localhost:8000/docs>.

The dashboard has eight pages: Overview, Risk Monitoring, User Investigation, Anomaly Detection, Behavioral Clustering, Association Rules, Behavioral Analytics and Reports. Filters live in the URL, so a filtered view can be bookmarked or shared, and every table can be exported to CSV. The Reports page prints to PDF.

Run the API tests (they check the responses against the CSV results):

```powershell
python -m pip install -r backend/requirements-dev.txt
cd backend
python -m pytest
```

Two small result files are produced by scripts rather than notebooks:

- `results/analytics/hourly_activity.csv`: `python scripts/build_activity_profile.py` (needs `data/cleaned/`)
- `results/clustering/clustering_evaluation.json`: `python scripts/export_clustering_evaluation.py`

## 👥 Team Responsibilities

The project is organized for a seven-person team. Responsibilities can be adjusted by agreement, but the interfaces and output schemas should be shared before implementation.

| Team member | Responsibility | Expected deliverables |
|---|---|---|
| **Mohamed** | Data engineering | Dataset documentation, cleaning and preprocessing code, cleaned data |
| **Esraa** | Exploratory data analysis | EDA notebook, charts, and findings report |
| **Islam** | Feature engineering | User-Day feature dataset and feature dictionary |
| **Maraim** | Clustering | Cluster labels, saved model if applicable, evaluation, and plots |
| **Entsar** | Anomaly detection | Anomaly scores/labels, model if applicable, and evaluation |
| **Asmaa** | Association mining | Frequent itemsets, association rules, metrics, and visualizations |
| **Doha** | Integration and dashboard | Pipeline integration, Streamlit pages, and final demonstration |

### Integration workflow

1. Person 1 documents and prepares the cleaned event data.
2. Person 2 explores the cleaned data and shares findings with the team.
3. Person 3 builds the agreed User-Day feature dataset.
4. Persons 4, 5, and 6 consume the same feature definitions and produce their respective outputs.
5. The team agrees on join keys and output column names before integration.
6. Person 7 combines compatible outputs and connects them to the dashboard.
7. The team tests the end-to-end workflow and documents limitations.

**Integration convention:** where applicable, use a consistent user identifier and date as the User-Day join key. Document any exceptions and ensure that joining outputs does not duplicate or misalign records.

## 🧪 Evaluation & Responsible Interpretation

- Evaluate clustering with suitable internal metrics, such as Silhouette Score, where appropriate.
- If reliable ground-truth labels are available for the selected release and evaluation setup, consider suitable classification-style metrics such as precision, recall, and F1. Do not assume these metrics are valid for every unsupervised output.
- Avoid data leakage: keep ground-truth labels out of unsupervised model features unless a specifically justified supervised experiment is being performed.
- Report dataset limitations, threshold choices, and the possibility of false positives.
- Treat findings as indicators for human review, not automatic accusations or decisions about employees.

## 🔐 Dataset & Repository Notes

- The dataset used is **CERT r4.2**. The raw `insiders.csv` covers several releases; `data/cleaned/insiders_clean.csv` keeps only the r4.2 insiders.
- Dataset files and available fields can differ by release; verify the actual schema before finalizing features.
- Keep raw data out of version control. Share only files that the team is permitted to distribute.
- Do not commit credentials, private configuration, or environment files.
- Store methodology, feature definitions, and reproducible instructions alongside the code.

## 🗺️ Development Status

**Current status: Project structure initialized; analysis modules and dashboard are under development.**

Planned capabilities described in this README are project goals, not a claim that all algorithms, outputs, or dashboard pages are already implemented.

## 🚀 Expected Deliverables

1. **Data Mining Pipeline:** preprocessing, feature engineering, and analysis modules.
2. **Analytical Outputs:** cluster assignments, anomaly results, association rules, and documented risk indicators.
3. **Interactive Dashboard:** an interface for exploring users, behavioral patterns, and analytical evidence.
4. **Project Documentation:** dataset notes, feature dictionary, methodology, evaluation, and limitations.

---
