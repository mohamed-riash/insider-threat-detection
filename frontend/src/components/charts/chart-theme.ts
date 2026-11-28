export const axisTick = { fill: "#958e80", fontSize: 10.5, fontFamily: "Geist Mono Variable, ui-monospace, monospace" };
export const gridStroke = "rgb(235 230 219 / 0.06)";
export const cursorFill = "rgb(235 230 219 / 0.05)";
export const markerStroke = "#0c0b0a";

// Primary data ink: bone on graphite, like print.
export const SERIES = "#ebe6db";

// Reference categorical order (dark steps), validated for adjacent pairs.
// Assigned by entity (cluster id), never by rank.
export const CATEGORICAL = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

export function clusterColor(clusterId: number) {
  return CATEGORICAL[clusterId % CATEGORICAL.length]!;
}

// Validated as a set (all pairs) on the dark surface; always shown next to a text label.
export const COMPONENT_COLORS = {
  anomaly: "#b7e22c",
  behavior: "#338ced",
  association: "#e76624",
} as const;

export const COMPONENT_LABELS = {
  anomaly: "Anomaly severity",
  behavior: "Behavioural deviation",
  association: "Association evidence",
} as const;

// Anomalies are the signals the model picks up, so they wear the accent colour.
export const ANOMALY_COLOR = "#b7e22c";
export const NEUTRAL_BAR = "#57524a";
