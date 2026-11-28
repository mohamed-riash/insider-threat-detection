export const axisTick = { fill: "#94a3b8", fontSize: 11 };
export const gridStroke = "rgb(148 163 184 / 0.1)";
export const cursorFill = "rgb(148 163 184 / 0.08)";

// Reference categorical order (dark steps), validated for adjacent pairs.
// Assigned by entity (cluster id), never by rank.
export const CATEGORICAL = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

export function clusterColor(clusterId: number) {
  return CATEGORICAL[clusterId % CATEGORICAL.length]!;
}

// Validated as a set (all pairs) on the dark surface; always shown next to a text label.
export const COMPONENT_COLORS = {
  anomaly: "#9887ef",
  behavior: "#e24d8b",
  association: "#0aac23",
} as const;

export const COMPONENT_LABELS = {
  anomaly: "Anomaly severity",
  behavior: "Behavioural deviation",
  association: "Association evidence",
} as const;

export const ANOMALY_COLOR = "#a78bfa";
export const NEUTRAL_BAR = "#475569";
