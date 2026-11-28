import {
  Activity,
  ChartColumn,
  FileChartColumn,
  GitBranch,
  LayoutDashboard,
  Network,
  ShieldAlert,
  UserSearch,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  description: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: "Overview",
    path: "/dashboard",
    icon: LayoutDashboard,
    description: "Organisation-wide risk posture at a glance",
  },
  {
    label: "Risk Monitoring",
    path: "/risk",
    icon: ShieldAlert,
    description: "User risk ranking, levels and trends",
  },
  {
    label: "User Investigation",
    path: "/users",
    icon: UserSearch,
    description: "Day-by-day history and evidence for a single user",
  },
  {
    label: "Anomaly Detection",
    path: "/anomalies",
    icon: Activity,
    description: "Isolation Forest results across all user-days",
  },
  {
    label: "Behavioral Clustering",
    path: "/clustering",
    icon: Network,
    description: "K-Means behavioural groups and their profiles",
  },
  {
    label: "Association Rules",
    path: "/association",
    icon: GitBranch,
    description: "Apriori patterns and matching user-day evidence",
  },
  {
    label: "Behavioral Analytics",
    path: "/analytics",
    icon: ChartColumn,
    description: "Logon, device, file and email activity",
  },
  {
    label: "Reports",
    path: "/reports",
    icon: FileChartColumn,
    description: "Summaries and exports for review",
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
