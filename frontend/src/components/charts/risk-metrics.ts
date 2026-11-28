import type { TrendMetric } from "@/components/charts/trend-card";
import { ANOMALY_COLOR } from "@/components/charts/chart-theme";
import { formatInteger } from "@/lib/format";
import type { TimelinePoint } from "@/types/api";

export const RISK_TIMELINE_METRICS: TrendMetric<TimelinePoint>[] = [
  {
    key: "risk",
    label: "Average risk",
    description: "mean daily risk score across active users",
    color: "#22d3ee",
    value: (point) => point.average_risk_score,
    aggregate: "mean",
    format: (value) => value.toFixed(1),
    domain: [0, 100],
  },
  {
    key: "flagged",
    label: "High & critical",
    description: "user-days scored High or Critical",
    color: "#f97316",
    value: (point) => point.high_risk_days + point.critical_risk_days,
    aggregate: "sum",
    format: formatInteger,
  },
  {
    key: "anomalies",
    label: "Anomalies",
    description: "user-days flagged by Isolation Forest",
    color: ANOMALY_COLOR,
    value: (point) => point.anomaly_days,
    aggregate: "sum",
    format: formatInteger,
  },
];
