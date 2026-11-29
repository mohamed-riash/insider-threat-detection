export type RiskLevel = "Low" | "Moderate" | "High" | "Critical";
export type SortDirection = "asc" | "desc";
export type Component = "anomaly" | "behavior" | "association";

export interface HealthResponse {
  status: string;
  version: string;
  dataset_start_date: string;
  dataset_end_date: string;
}

export interface Period {
  start_date: string;
  end_date: string;
  dataset_start_date: string;
  dataset_end_date: string;
}

export interface Pagination {
  page: number;
  page_size: number;
  total: number;
  pages: number;
}

export interface Paginated<T> {
  items: T[];
  pagination: Pagination;
}

export interface DateRange {
  start_date?: string;
  end_date?: string;
}

export interface LevelCount {
  risk_level: RiskLevel;
  count: number;
  percentage: number;
}

export interface TimelinePoint {
  date: string;
  user_day_count: number;
  average_risk_score: number;
  maximum_risk_score: number;
  anomaly_days: number;
  high_risk_days: number;
  critical_risk_days: number;
}

export interface RiskAlert {
  user_id: string;
  date: string;
  risk_score: number;
  risk_level: RiskLevel;
  is_anomaly: boolean;
  cluster_id: number;
  top_pattern: string | null;
}

export interface UserRiskSummary {
  user_id: string;
  risk_score: number;
  risk_level: RiskLevel;
  /** The user score is the user's highest daily score; this is the day it happened. */
  peak_date: string;
  anomaly_days: number;
  high_risk_days: number;
  critical_risk_days: number;
  cluster_id: number;
  last_assessment: string;
}

export interface UserRiskRow extends UserRiskSummary {
  historical_risk_score: number | null;
  recent_risk_score: number | null;
  average_daily_risk: number;
  maximum_daily_risk: number;
  observed_days: number;
}

// Overview

export interface OverviewKpis {
  total_users: number;
  total_user_days: number;
  anomaly_days: number;
  anomaly_rate_percent: number;
  high_risk_days: number;
  critical_risk_days: number;
  average_daily_risk: number | null;
  high_risk_users: number;
  critical_risk_users: number;
  assessed_users: number;
}

export interface RiskDistributionItem {
  risk_level: RiskLevel;
  user_day_count: number;
  percentage: number;
}

export interface OverviewResponse {
  period: Period;
  kpis: OverviewKpis;
  risk_distribution: RiskDistributionItem[];
  timeline: TimelinePoint[];
  recent_alerts: RiskAlert[];
  top_risk_users: UserRiskSummary[];
}

// Risk monitoring

export interface RiskSummaryResponse {
  period: Period;
  kpis: {
    assessed_users: number;
    average_user_score: number | null;
    high_risk_users: number;
    critical_risk_users: number;
    users_with_flagged_days: number;
    high_risk_days: number;
    critical_risk_days: number;
    average_daily_risk: number | null;
  };
  user_distribution: LevelCount[];
  day_distribution: LevelCount[];
  score_histogram: { bin_start: number; bin_end: number; users: number }[];
  timeline: TimelinePoint[];
  thresholds: Record<RiskLevel, [number, number]>;
}

export type UserSort =
  | "risk_score"
  | "peak_date"
  | "user_id"
  | "anomaly_days"
  | "high_risk_days"
  | "critical_risk_days"
  | "cluster_id"
  | "last_assessment"
  | "average_daily_risk"
  | "maximum_daily_risk";

export interface UserListParams {
  page: number;
  page_size: number;
  risk_level?: RiskLevel[];
  search?: string;
  cluster_id?: number;
  sort_by: UserSort;
  sort_dir: SortDirection;
}

// User investigation

export interface UserProfile {
  user_id: string;
  risk_score: number;
  risk_level: RiskLevel;
  peak_date: string;
  cluster_id: number;
  last_assessment: string;
  first_seen: string;
  observed_days: number;
  kpis: {
    average_risk: number;
    maximum_risk: number;
    recent_risk: number | null;
    historical_risk: number | null;
    anomaly_days: number;
    high_risk_days: number;
    critical_risk_days: number;
    pattern_days: number;
  };
  historical_vs_recent: {
    historical_score: number | null;
    recent_score: number | null;
    historical_average_daily: number | null;
    recent_average_daily: number | null;
    recent_window_start: string;
    recent_window_end: string;
  };
  components: { component: Component; weight: number; average_score: number; weighted_contribution: number }[];
  behavior: { feature: string; label: string; group: string; user_mean: number; population_mean: number }[];
  level_distribution: LevelCount[];
  cluster_distribution: { cluster_id: number; days: number }[];
}

export interface UserDay {
  date: string;
  risk_score: number;
  risk_level: RiskLevel;
  is_anomaly: boolean;
  anomaly_score: number;
  cluster_id: number;
  anomaly_component: number;
  behavior_component: number;
  association_component: number;
  top_pattern: string | null;
}

export interface UserTimelineResponse {
  user_id: string;
  items: UserDay[];
}

export interface RuleBrief {
  rule_id: string;
  antecedent: string;
  consequent: string;
  itemset: string;
  support: number;
  confidence: number;
  lift: number;
  theme: string;
  strength: string;
}

export interface UserEvidence {
  user_id: string;
  date: string;
  risk_score: number;
  risk_level: RiskLevel;
  is_anomaly: boolean;
  anomaly_score: number;
  cluster_id: number;
  components: { component: Component; weight: number; score: number; weighted_contribution: number }[];
  deviation: { personal: number; global: number; combined: number };
  top_deviations: { feature: string; label: string; observed: number; deviation: number }[];
  features: { feature: string; label: string; observed: number; user_baseline: number }[];
  association: {
    active_risk_items: number;
    pattern_count: number;
    max_lift: number;
    evidence_score: number;
    top_pattern: string | null;
    rule: RuleBrief | null;
    user_flag_rate: number | null;
  };
}

// Anomalies

export interface AnomalySummaryResponse {
  period: Period;
  kpis: {
    total_user_days: number;
    anomaly_days: number;
    normal_days: number;
    anomaly_rate_percent: number;
    users_with_anomalies: number;
    anomalies_not_high_risk: number;
    decision_boundary: number | null;
  };
  histogram: { bin_start: number; bin_end: number; normal: number; anomaly: number }[];
  timeline: { date: string; user_days: number; anomaly_days: number; anomaly_rate_percent: number }[];
  by_risk_level: { risk_level: RiskLevel; normal: number; anomaly: number }[];
  by_cluster: { cluster_id: number; user_days: number; anomaly_days: number; anomaly_rate_percent: number }[];
  top_users: {
    user_id: string;
    anomaly_days: number;
    observed_days: number;
    anomaly_rate_percent: number;
    lowest_score: number;
    risk_level: RiskLevel;
    risk_score: number;
  }[];
}

export interface AnomalyRecord {
  user_id: string;
  date: string;
  anomaly_score: number;
  severity: number;
  risk_score: number;
  risk_level: RiskLevel;
  cluster_id: number;
  top_pattern: string | null;
}

export type AnomalySort = "anomaly_score" | "date" | "risk_score" | "user_id";

export interface AnomalyListParams extends DateRange {
  page: number;
  page_size: number;
  search?: string;
  risk_level?: RiskLevel[];
  cluster_id?: number;
  sort_by: AnomalySort;
  sort_dir: SortDirection;
}

// Clustering

export interface ClusterTrait {
  feature: string;
  label: string;
  z_score: number;
}

export interface ClusterSummary {
  cluster_id: number;
  user_days: number;
  users: number;
  share_percent: number;
  average_risk: number;
  anomaly_days: number;
  anomaly_rate_percent: number;
  high_critical_days: number;
  average_behavior_deviation: number;
  description: string;
  traits: ClusterTrait[];
}

export interface ClusteringEvaluation {
  source: string;
  algorithm: string;
  selected_k: number;
  final_silhouette: number;
  silhouette_sample_size: number | null;
  scores: { k: number; inertia: number; silhouette: number }[];
}

export interface ClustersResponse {
  evaluation: ClusteringEvaluation | null;
  features: { feature: string; label: string }[];
  clusters: ClusterSummary[];
  profiles: { cluster_id: number; means: number[]; z_scores: number[] }[];
  pca: {
    explained_variance: [number, number];
    points_per_cluster: number;
    points: { user_id: string; date: string; cluster_id: number; pc1: number; pc2: number; is_anomaly: boolean }[];
    centroids: { cluster_id: number; pc1: number; pc2: number }[];
    loadings: { feature: string; label: string; pc1: number; pc2: number }[];
  };
}

export interface ClusterDetail extends ClusterSummary {
  features: { feature: string; label: string; cluster_mean: number; overall_mean: number }[];
  level_distribution: LevelCount[];
  top_users: { user_id: string; days: number; anomaly_days: number; risk_level: RiskLevel; risk_score: number }[];
}

export interface ClusterMember {
  user_id: string;
  date: string;
  risk_score: number;
  risk_level: RiskLevel;
  is_anomaly: boolean;
  login_count: number;
  usb_connect_count: number;
  file_copy_count: number;
  email_count: number;
}

export interface ClusterMembersParams {
  page: number;
  page_size: number;
  search?: string;
  anomalies_only?: boolean;
  sort_by: "risk_score" | "date" | "user_id";
  sort_dir: SortDirection;
}

// Association

export type RuleSet = "all" | "filtered" | "distinct" | "top" | "scoring";
export type RuleTheme = "USB / files" | "Email" | "Login";
export type RuleStrength = "Strong" | "Moderate" | "Weak";
export type RuleSort = "lift" | "support" | "confidence" | "leverage" | "itemset_size";

export interface Rule {
  rule_id: string;
  antecedent: string;
  consequent: string;
  itemset: string;
  itemset_size: number;
  antecedent_support: number;
  consequent_support: number;
  support: number;
  confidence: number;
  lift: number;
  leverage: number;
  conviction: number | null;
  is_structural: boolean;
  is_near_structural: boolean;
  is_risk_rule: boolean;
  theme: RuleTheme;
  strength: RuleStrength;
  is_filtered: boolean;
  is_distinct: boolean;
  is_top: boolean;
  is_scoring_pattern: boolean;
}

export interface AssociationSummaryResponse {
  period: Period;
  counts: {
    all_rules: number;
    filtered_rules: number;
    distinct_rules: number;
    top_rules: number;
    scoring_patterns: number;
    frequent_itemsets: number;
  };
  evidence: { user_days: number; pattern_days: number; pattern_rate_percent: number; users_with_pattern: number };
  funnel: { step: string; rules: number; removed: number }[];
  top_rules: Rule[];
  themes: { theme: RuleTheme; rules: number }[];
  strengths: { strength: RuleStrength; rules: number }[];
  item_support: { itemset: string; support: number; n_user_days: number }[];
  pattern_days: { rule_id: string; itemset: string | null; lift: number | null; days: number; users: number }[];
}

export interface RuleListParams {
  page: number;
  page_size: number;
  rule_set: RuleSet;
  min_support?: number;
  min_confidence?: number;
  min_lift?: number;
  theme?: RuleTheme[];
  strength?: RuleStrength[];
  search?: string;
  exclude_structural?: boolean;
  sort_by: RuleSort;
  sort_dir: SortDirection;
}

export interface RuleEvidenceDay {
  user_id: string;
  date: string;
  risk_score: number;
  risk_level: RiskLevel;
  is_anomaly: boolean;
  pattern_count: number;
  active_risk_items: number;
  evidence_score: number;
  user_flag_rate: number;
}

export interface RuleDetailResponse {
  pagination: Pagination;
  rule: Rule;
  period: Period;
  evidence_available: boolean;
  matching_days: number;
  matching_users: number;
  average_risk: number | null;
  evidence: RuleEvidenceDay[];
}

export interface Itemset {
  itemset: string;
  size: number;
  support: number;
  n_user_days: number;
}

// Analytics

export interface ActivityResponse {
  period: Period;
  total_user_days: number;
  sources: {
    source: "logon" | "usb" | "file" | "email";
    events: number;
    per_user_day: number;
    active_day_share_percent: number;
    after_hours_share_percent: number;
    weekend_share_percent: number;
  }[];
  trend_features: { feature: string; label: string }[];
  daily: ({ date: string; active_users: number } & Record<string, number | string>)[];
  weekday_profile: {
    weekday: string;
    user_days: number;
    logon_events: number;
    usb_events: number;
    file_events: number;
    email_events: number;
  }[];
  hourly: {
    scope: string;
    by_hour: ({ hour: number } & Record<string, number>)[];
    weekday_hour: { weekday: string; hours: number[] }[];
  } | null;
  distributions: {
    feature: string;
    label: string;
    active_days: number;
    zero_days: number;
    p99: number | null;
    max: number | null;
    bins: { bin_start: number; bin_end: number; days: number }[];
  }[];
  feature_summary: {
    feature: string;
    label: string;
    mean: number | null;
    median: number | null;
    p95: number | null;
    max: number | null;
    active_day_share_percent: number;
  }[];
}

// Reports

export interface ReportSummaryResponse {
  generated_at: string;
  period: Period;
  risk: {
    kpis: RiskSummaryResponse["kpis"];
    user_distribution: LevelCount[];
    day_distribution: LevelCount[];
    thresholds: Record<RiskLevel, [number, number]>;
  };
  top_users: UserRiskRow[];
  top_days: RiskAlert[];
  anomalies: {
    kpis: AnomalySummaryResponse["kpis"];
    top_users: AnomalySummaryResponse["top_users"];
  };
  clusters: Omit<ClusterSummary, "traits">[];
  clustering_evaluation: ClusteringEvaluation | null;
  association: {
    counts: AssociationSummaryResponse["counts"];
    evidence: AssociationSummaryResponse["evidence"];
    top_rules: Rule[];
  };
  methodology: {
    daily_score_weights: Record<string, number>;
    user_score: string;
    risk_level_thresholds: Record<RiskLevel, [number, number]>;
    recent_window_days: number;
    recent_window_start: string;
    recent_window_end: string;
    notes: string[];
  };
}

export type ExportDataset = "users" | "daily" | "anomalies" | "clusters" | "rules";

export interface RadarUser {
  user_id: string;
  risk_score: number;
  risk_level: RiskLevel;
  cluster_id: number;
  anomaly_days: number;
}

// Evaluation against the known r4.2 insiders

export interface FlagStats {
  flagged: number;
  true_positives: number;
  precision: number;
  recall: number;
}

export interface EvaluationResponse {
  dataset: string;
  insiders: number;
  users: number;
  user_days: number;
  incident_days: number;
  note: string;
  user_level: {
    positives: number;
    total: number;
    base_rate: number;
    roc_auc: number;
    average_precision: number;
    at_k: { k: number; hits: number; precision: number; recall: number }[];
    by_risk_level: { risk_level: RiskLevel; users: number; insiders: number }[];
  };
  day_level: {
    positives: number;
    total: number;
    base_rate: number;
    roc_auc: number;
    average_precision: number;
    components: { component: Component; roc_auc: number }[];
    isolation_forest_flags: FlagStats;
    high_or_critical_days: FlagStats;
  };
  aggregation_comparison: { method: string; roc_auc: number; average_precision: number; insiders_in_top_50: number }[];
  by_scenario: {
    scenario: number;
    description: string;
    insiders: number;
    median_rank: number;
    best_rank: number;
    in_top_50: number;
    in_top_100: number;
    high_or_critical: number;
    peak_in_incident: number;
    peak_near_incident: number;
    incident_days: number;
    incident_day_auc: number;
  }[];
  insider_ranking: {
    user_id: string;
    scenario: number;
    start: string;
    end: string;
    rank: number;
    risk_score: number;
    risk_level: RiskLevel;
    peak_date: string;
    peak_in_incident: boolean;
    peak_days_from_incident: number;
    best_incident_day_score: number | null;
  }[];
}
