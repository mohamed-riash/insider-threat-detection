# Anomaly Detection Report
## Isolation Forest – Insider Threat Detection System

### 1. Objective

The objective of the Anomaly Detection component is to identify unusual user-day behavioral patterns that deviate from normal activity within the organization.

Isolation Forest is used as an unsupervised machine learning algorithm to detect potentially suspicious activities without requiring labeled training data.

The detected anomalies can help security analysts identify unusual behavior for further investigation.

### 2. Dataset Description

The model uses the processed User-Day Behavioral Dataset generated during the Feature Engineering stage.

- **Total Records:** 330,452
- **Features Used:** 17 numerical behavioral features
- **Record Level:** One record per user per day
- **Metadata:** User ID and date

The behavioral features cover:

- Login and logoff activity.
- After-hours and weekend login activity.
- USB connection and disconnection activity.
- File activity.
- Email activity.
- External email activity.
- Email attachments and message size.

The `unique_files_copied` feature was excluded from model input because it was identical to `file_copy_count` across all records.

### 3. Data Preparation

Before training the model, the dataset was inspected and checked for data quality issues.

The following checks were performed:

- Missing values inspection.
- Duplicate records inspection.
- Duplicate user-day records inspection.
- Numerical feature inspection.
- Constant feature inspection.
- Zero-value distribution analysis.
- Correlation analysis.
- Negative and infinite value checks.

The dataset contained no missing values, duplicate records, negative values, or infinite values.

The two metadata columns (`user` and `date_only`) were excluded from model input because they are identifiers rather than numerical behavioral features.

### 4. Model Selection

Isolation Forest was selected because it is an unsupervised anomaly detection algorithm suitable for identifying unusual observations in behavioral datasets.

The algorithm works by randomly selecting features and split values to isolate individual records.

Unusual observations tend to be isolated with shorter paths than normal observations.

The model combines multiple isolation trees to determine whether a record represents an anomaly.

### 5. Model Configuration

The model was initialized using the following parameters:

| Parameter | Value | Description |
|---|---|---|
| n_estimators | 100 | Number of isolation trees |
| contamination | 0.01 | Expected proportion of anomalies used for threshold selection |
| random_state | 42 | Ensures reproducibility |
| n_jobs | -1 | Uses all available CPU cores |

### 6. Model Training and Prediction

The model was trained using the 17 selected numerical behavioral features.

The `fit()` method was used to build the isolation trees.

After training, the `predict()` method classified each record into:

- `1`: Normal record.
- `-1`: Anomalous record.

The `decision_function()` method was also used to calculate anomaly scores for individual records.

Lower anomaly scores indicate more unusual observations.

### 7. Detection Results

The model processed 330,452 user-day records.

| Classification | Number of Records | Percentage |
|---|---:|---:|
| Normal | 327,147 | 99% |
| Anomalies | 3,305 | 1% |
| Total | 330,452 | 100% |

The detected anomalies were extracted and sorted according to their anomaly scores to identify the most unusual records.

The users with the highest numbers of detected anomalous records were also identified.

### 8. Anomalous Behavior Analysis

A detailed analysis was performed on selected anomalous records to understand the behavioral patterns associated with the detected anomalies.

The most anomalous record in the inspected results belonged to:

- **User:** DLM0051
- **Date:** 2011-04-02
- **Anomaly Score:** -0.151761

The record showed the following activities:

| Behavioral Feature | Observed Value |
|---|---:|
| Login Count | 3 |
| Weekend Login | 3 |
| USB Connections | 8 |
| USB Weekend Activity | 8 |
| File Events | 25 |
| File Weekend Activity | 25 |
| Email Count | 18 |
| Emails After Hours | 18 |
| Email Weekend Activity | 18 |
| Total Attachments | 17 |
| External Emails | 11 |

The anomalous record was compared with the user's average behavioral activity across all recorded days.

The comparison revealed that:

- Weekend login activity was higher than the user's average.
- USB activity during weekends was considerably higher than the user's average.
- File activity during weekends was significantly higher than the user's average.
- After-hours and weekend email activity were substantially higher than the user's average.
- The overall number of file events and emails was relatively close to the user's average.

These observations suggest that the timing and distribution of activities contributed to the unusual behavioral pattern.

### 9. Limitations

- An anomaly does not necessarily indicate malicious insider activity.
- The `contamination` parameter controls the expected anomaly proportion and does not represent the actual malicious-user rate.
- Isolation Forest identifies unusual patterns but does not independently determine the reason behind an activity.
- Further investigation and correlation with other security information are required before identifying a potential insider threat.
- The user-average comparison includes all recorded days, including anomalous days.

### 10. Output

The detected anomalous records, including user information, dates, predictions, anomaly scores, and original behavioral features, were exported to:

`results/anomaly/anomaly_detection_results.csv`

This output can be used by the project integration and dashboard components for further analysis and visualization.

### 11. Conclusion

The Isolation Forest component successfully identified 3,305 anomalous user-day records from 330,452 records.

The analysis demonstrated the importance of examining behavioral patterns, particularly activity timing, rather than relying only on total activity counts.

The resulting anomaly records provide an additional source of information for the Insider Threat Detection System and support further security investigation.