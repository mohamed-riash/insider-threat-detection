import { CircleAlert, OctagonAlert, ShieldCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import type { RiskLevel } from "@/types/api";

export const RISK_LEVELS: RiskLevel[] = ["Low", "Moderate", "High", "Critical"];

interface RiskStyle {
  color: string;
  icon: LucideIcon;
  badge: string;
  bar: string;
}

export const riskStyles: Record<RiskLevel, RiskStyle> = {
  Low: {
    color: "var(--color-risk-low)",
    icon: ShieldCheck,
    badge: "border-risk-low/30 bg-risk-low/10 text-risk-low",
    bar: "bg-risk-low",
  },
  Moderate: {
    color: "var(--color-risk-moderate)",
    icon: CircleAlert,
    badge: "border-risk-moderate/30 bg-risk-moderate/10 text-risk-moderate",
    bar: "bg-risk-moderate",
  },
  High: {
    color: "var(--color-risk-high)",
    icon: TriangleAlert,
    badge: "border-risk-high/40 bg-risk-high/10 text-risk-high",
    bar: "bg-risk-high",
  },
  Critical: {
    color: "var(--color-risk-critical)",
    icon: OctagonAlert,
    badge: "border-risk-critical/50 bg-risk-critical/15 text-risk-critical",
    bar: "bg-risk-critical",
  },
};
