import {
  Activity,
  ChartColumn,
  CircleCheckBig,
  FileChartColumn,
  GitBranch,
  LayoutDashboard,
  Network,
  ShieldAlert,
  UserSearch,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  number: string;
  label: string;
  short: string;
  path: string;
  icon: LucideIcon;
  description: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    number: "01",
    label: "Overview",
    short: "Overview",
    path: "/dashboard",
    icon: LayoutDashboard,
    description: "The state of the organisation in one read: who is running hot, when it happened, and what to look at first.",
  },
  {
    number: "02",
    label: "Risk Monitoring",
    short: "Risk",
    path: "/risk",
    icon: ShieldAlert,
    description: "Every user ranked by the Risk Engine, with the levels, scores and trends behind the ranking.",
  },
  {
    number: "03",
    label: "User Investigation",
    short: "Investigate",
    path: "/users",
    icon: UserSearch,
    description: "One person, day by day: what they did, how it compares, and the evidence for each score.",
  },
  {
    number: "04",
    label: "Anomaly Detection",
    short: "Anomalies",
    path: "/anomalies",
    icon: Activity,
    description: "Days that Isolation Forest found statistically unusual, and how they relate to risk.",
  },
  {
    number: "05",
    label: "Behavioral Clustering",
    short: "Clusters",
    path: "/clustering",
    icon: Network,
    description: "Eight behavioural groups found by K-Means, what sets each apart, and who belongs where.",
  },
  {
    number: "06",
    label: "Association Rules",
    short: "Patterns",
    path: "/association",
    icon: GitBranch,
    description: "Behaviours that travel together, mined with Apriori, and the days they showed up.",
  },
  {
    number: "07",
    label: "Behavioral Analytics",
    short: "Activity",
    path: "/analytics",
    icon: ChartColumn,
    description: "Logon, device, file and email activity across time, hours and weekdays.",
  },
  {
    number: "08",
    label: "Model Evaluation",
    short: "Evaluation",
    path: "/evaluation",
    icon: CircleCheckBig,
    description: "How well the scores rank the 70 known insiders in CERT r4.2, scenario by scenario.",
  },
  {
    number: "09",
    label: "Reports",
    short: "Reports",
    path: "/reports",
    icon: FileChartColumn,
    description: "A printable brief of the findings, and every dataset as CSV.",
  },
];

export function findNavItem(pathname: string) {
  return NAV_ITEMS.find((item) => pathname === item.path || pathname.startsWith(`${item.path}/`));
}

// Only the shared filters travel between pages; page-specific params stay behind.
const SHARED_PARAMS = ["start_date", "end_date"];

export function withSharedParams(path: string, search: string) {
  const current = new URLSearchParams(search);
  const kept = new URLSearchParams();
  for (const key of SHARED_PARAMS) {
    const value = current.get(key);
    if (value) kept.set(key, value);
  }
  const query = kept.toString();
  return query ? `${path}?${query}` : path;
}
