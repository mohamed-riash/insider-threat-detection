# Integration of Analytical Results

## Insider Threat Detection & Behavioral Analysis System

### 1. Introduction

This stage focuses on integrating the outputs of the three analytical approaches developed in the project: Isolation Forest, K-Means Clustering, and Apriori Association Rule Mining.

The purpose of integration is to combine the analytical results with the original user-day behavioral features into a unified dataset. This dataset provides a comprehensive view of user activities and serves as the foundation for the subsequent risk assessment stage.

### 2. Objectives

The main objectives of the integration stage are:

- Combine the outputs of different analytical models.
- Establish a common structure for all analytical results.
- Align records using user identifiers and activity dates.
- Validate data consistency and completeness.
- Prepare a unified dataset for behavioral deviation analysis and hybrid risk assessment.

### 3. Analytical Components

#### 3.1. Isolation Forest – Anomaly Detection

Isolation Forest identifies unusual user-day activity patterns.

The integration process uses:

- `user`
- `date_only`
- `prediction`
- `anomaly_score`

The prediction indicates whether a record was classified as an anomaly (`-1`) or model-normal (`1`). The anomaly score represents the relative anomaly measurement.

#### 3.2. K-Means – Behavioral Clustering

K-Means groups user-day records according to similarities in their behavioral features.

The integration process uses:

- `user`
- `date_only`
- `cluster`

The cluster label provides behavioral context for each user-day record. Cluster membership is not treated as a direct indication of malicious activity.

#### 3.3. Apriori – Association Rule Mining

Apriori identifies relationships and recurring combinations between behavioral activities.

The integration process uses the user-day evidence dataset, which includes:

- `assoc_active_risk_items`
- `assoc_pattern_count`
- `assoc_max_lift`
- `assoc_top_pattern`
- `assoc_top_rule_id`
- `assoc_evidence_score`
- `assoc_pattern_flag`
- `assoc_user_flag_rate`

The strongest association rules are maintained separately in `association_rules_top.csv` because they represent rule-level information rather than individual user-day records.

### 4. Integration Methodology

#### 4.1. Original Behavioral Dataset

The original `user_daily_features.csv` dataset is used as the base dataset.

Each record represents a specific user's behavioral activity on a particular date.

#### 4.2. Common Integration Keys

The integration process uses two common attributes:

- `user`: identifies the user.
- `date_only`: identifies the activity date.

Together, these attributes form the composite key used to align the analytical outputs.

#### 4.3. Data Validation

Before merging, the following validation checks are performed:

- Verify the expected columns in each dataset.
- Check for duplicate user-date records.
- Verify that the datasets contain matching user-day keys.
- Check the consistency of record counts.
- Validate missing values in required analytical outputs.

#### 4.4. Data Merging

The analytical outputs are merged with the original behavioral dataset using the common keys:

`user` and `date_only`.

A one-to-one merge validation is applied to ensure that each user-day record corresponds to exactly one record in each analytical result dataset.

The resulting integrated dataset combines original behavioral features with anomaly detection, clustering, and association evidence.

### 5. Integration Results

The integrated dataset contains:

- Original user-day behavioral features.
- Isolation Forest predictions and anomaly scores.
- K-Means cluster assignments.
- Apriori association evidence.

The resulting dataset contains **330,452 user-day records**, representing **1,000 users**.

The Isolation Forest results include:

- 327,147 model-normal records.
- 3,305 model-detected anomaly records.

The integrated dataset has 31 columns and is saved as:

`integrated_user_day_results.csv`

### 6. Output Files

The main outputs used in this stage are:

| File                              | Description                          |
| --------------------------------- | ------------------------------------ |
| `integrated_user_day_results.csv` | Unified analytical dataset           |
| `association_rules_top.csv`       | Strongest selected association rules |

The integrated dataset is stored in the project's risk results directory.

### 7. Role in the Overall System

The integration stage connects the independent analytical approaches into one consistent data structure.

Its output is subsequently used by:

- Behavioral Deviation Analysis, which compares individual behavior with personal and global baselines.
- Hybrid Risk Assessment, which combines anomaly severity, behavioral deviation, and association evidence into daily and user-level risk scores.
- Dashboard preparation, which organizes the results for visualization and investigation.

### 8. Limitations and Considerations

- Anomaly detection does not prove malicious intent.
- Cluster labels describe behavioral similarities and are not threat classifications.
- Association rules indicate recurring relationships, not confirmed security incidents.
- The integration process combines analytical evidence but does not independently determine whether a user is malicious.
- The reliability of the integrated results depends on the consistency and quality of the input datasets.

### 9. Conclusion

The integration stage successfully combines the outputs of Isolation Forest, K-Means, and Apriori with the original user-day behavioral features.

By using a shared user-date key and applying validation checks, the process produces a unified dataset that preserves the outputs of the different analytical approaches.

This integrated dataset provides the foundation for the subsequent behavioral deviation analysis and hybrid risk assessment stages of the Insider Threat Detection & Behavioral Analysis System.
