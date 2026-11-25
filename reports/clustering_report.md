# Clustering Analysis Report
## Insider Threat Detection & Behavioral Analysis System

### 1. Objective

The objective of this analysis is to apply K-Means clustering to discover groups of similar user-day behavioral profiles based on their activity patterns.

The clustering process aims to identify behavioral similarities without predefined labels, helping the project understand different patterns of user activity.

Clustering results represent behavioral similarities and do not directly indicate malicious activity.

### 2. Dataset Overview

The analysis was performed using the prepared User-Day Behavioral Features dataset.

- **Total Records:** 330,452
- **Total Columns:** 20
- **Numerical Behavioral Features:** 18
- **Metadata Columns:** 2 (`user`, `date_only`)
- **Missing Values:** None observed.

Each record represents the daily behavioral activity of a specific user.

### 3. Data Preparation and Feature Selection

Before applying K-Means, the dataset was inspected to identify metadata columns, redundant features, and highly correlated variables.

The following columns were excluded:

- `user`: User identifier, not a behavioral feature.
- `date_only`: Date identifier, not a behavioral feature.
- `unique_files_copied`: Excluded because it was identical to `file_copy_count`.
- `usb_disconnect_count`: Excluded because it was highly correlated with `usb_connect_count` (correlation = 0.999441).

Both `email_count` and `total_email_size` were retained because they represent different behavioral dimensions.

A total of **16 behavioral features** were selected for clustering.

### 4. Feature Scaling

StandardScaler was applied to the selected features before training K-Means.

This step was necessary because the features have different numerical ranges. Without scaling, features with larger values could dominate the distance calculations.

The scaled dataset contained 330,452 records and 16 features.

The scaled feature means were approximately zero, and their standard deviations were approximately one.

### 5. Selecting the Optimal Number of Clusters

The Elbow Method and Silhouette Score were used to evaluate different values of K.

The tested range was K = 2 to K = 12.

The Elbow Method showed a gradual decrease in inertia without a sharp, clearly defined elbow.

The Silhouette Score results were:

| K | Silhouette Score |
|---|---:|
| 2 | 0.2094 |
| 3 | 0.2553 |
| 4 | 0.2647 |
| 5 | 0.2924 |
| 6 | 0.2954 |
| 7 | 0.3042 |
| 8 | 0.3304 |
| 9 | 0.3052 |
| 10 | 0.2901 |
| 11 | 0.2940 |
| 12 | 0.2970 |

The highest Silhouette Score among the tested values was obtained at **K = 8**.

Therefore, K = 8 was selected as the final clustering configuration.

The Silhouette Score was calculated using a random sample of 3,000 records to reduce computational cost.

### 6. K-Means Model Training

The final K-Means model was configured with:

- **Number of Clusters:** 8
- **Random State:** 42
- **Number of Initializations:** 10
- **Training Records:** 330,452

The model was trained on the full scaled dataset, and every record was assigned to one of the eight clusters.

### 7. Cluster Distribution

The resulting cluster distribution was:

| Cluster | Records | Percentage |
|---|---:|---:|
| 0 | 7,258 | 2.20% |
| 1 | 13,946 | 4.22% |
| 2 | 120,791 | 36.55% |
| 3 | 760 | 0.23% |
| 4 | 15,018 | 4.54% |
| 5 | 4,694 | 1.42% |
| 6 | 2,124 | 0.64% |
| 7 | 165,861 | 50.19% |

Clusters 2 and 7 contain the majority of records, representing approximately 86.74% of the dataset.

Clusters 3 and 6 are considerably smaller. Their smaller sizes do not automatically indicate anomalies or malicious behavior.

### 8. Cluster Profiling

Cluster profiling was performed by calculating the average values of the original, unscaled behavioral features within each cluster.

The analysis revealed the following behavioral patterns:

| Cluster | Identified Behavioral Pattern |
|---|---|
| 0 | High Login Activity |
| 1 | After-hours Email Activity |
| 2 | Low General Activity |
| 3 | High Weekend Activity |
| 4 | High USB and File Copy Activity |
| 5 | Weekend Communication Activity |
| 6 | After-hours USB and File Activity |
| 7 | Regular Email Activity |

These descriptions summarize the dominant behavioral characteristics of each group.

They are descriptive interpretations of cluster averages, not classifications of user intent.

### 9. Cluster Visualization

A Heatmap was generated to visualize the behavioral differences between the eight clusters.

StandardScaler was applied to the cluster profile averages for visualization purposes only.

The Heatmap highlighted several distinct patterns:

- Cluster 3 showed high weekend USB, file-copy, and email activity.
- Cluster 4 showed high USB connection and file-copy activity.
- Cluster 6 showed elevated after-hours USB and file-copy activity.
- Cluster 1 showed elevated after-hours email activity.
- Cluster 2 showed relatively low activity across most behavioral features.

This visualization helped compare the behavioral characteristics of different clusters.

### 10. Model Evaluation

The final model achieved a Silhouette Score of:

**0.3304**

This score indicates some degree of cluster structure, with moderate separation and potential overlap between behavioral groups.

The result suggests that the clusters capture meaningful behavioral differences, although the separation is not perfect.

### 11. Key Findings and Limitations

#### Key Findings

- Eight behavioral groups were identified.
- Different clusters exhibited distinct activity patterns.
- Some clusters were characterized by after-hours activity, while others showed weekend-related activity.
- USB and file-copy behavior were important differentiating features in several clusters.
- The majority of records were concentrated in two clusters.

#### Limitations

- The Elbow Method did not show a sharp optimal point.
- The Silhouette Score indicates that some overlap exists between clusters.
- The cluster distribution is imbalanced.
- Cluster averages may hide variations between individual records.
- K-Means identifies behavioral similarity, not malicious intent.

Therefore, clustering results should be combined with other analytical methods, including anomaly detection and association rule mining, before drawing security-related conclusions.

### 12. Output Files

The clustering results were exported to:

`results/clustering/clustering_results.csv`

The output file contains:

- `user`
- `date_only`
- `cluster`

This file allows the clustering assignments to be integrated with the original behavioral dataset and the results of other project components.

### 13. Conclusion

K-Means clustering was successfully applied to the User-Day Behavioral Features dataset, producing eight behavioral groups from 330,452 records.

The analysis identified distinct activity patterns related to login behavior, email communication, USB usage, file copying, after-hours activity, and weekend activity.

The final Silhouette Score was 0.3304.

The clustering component provides an additional perspective on user behavior and can support the overall Insider Threat Detection & Behavioral Analysis System when combined with other analytical approaches.

**Final Note:** A cluster represents a group of behaviorally similar records, not a group of confirmed malicious users.