import type { TrendMetric } from "@/components/charts/trend-card";
import { ANOMALY_COLOR } from "@/components/charts/chart-theme";
import { formatInteger } from "@/lib/format";
import type { TimelinePoint } from "@/types/api";

export const RISK_TIMELINE_METRICS: TrendMetric<TimelinePoint>[] = [
  {
    key: "risk",
    label: "Average risk",
    description: "mean daily risk score across active users",
    color: "#ebe6db",
    value: (point) => point.average_risk_score,
    aggregate: "mean",
    format: (value) => value.toFixed(1),
    // Means sit well under 10, so cap the axis there; grow in steps of 10 only if the data does.
    // Six ticks on a multiple of 10 always land on even steps (0, 2, 4 … 10 or 0, 4, 8 … 20).
    domain: [0, (dataMax: number) => Math.max(10, Math.ceil(dataMax / 10) * 10)],
    tickCount: 6,
  },
  {
    key: "flagged",
    label: "High & critical",
    description: "user-days scored High or Critical",
    color: "#e5484d",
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
