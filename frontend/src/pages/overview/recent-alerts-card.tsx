import { Link, useLocation } from "react-router";
import { Activity, ChevronRight } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/state-views";
import { RiskBadge } from "@/components/risk-badge";
import { withSharedParams } from "@/components/layout/navigation";
import { formatDay, formatScore } from "@/lib/format";
import type { RiskAlert } from "@/types/api";

interface RecentAlertsCardProps {
  alerts: RiskAlert[];
}

export function RecentAlertsCard({ alerts }: RecentAlertsCardProps) {
  const { search } = useLocation();

  return (
    <Card>
      <CardHeader title="Recent alerts" description="Latest High and Critical user-days to review" />
      <CardContent className="px-2 pt-2">
        {alerts.length === 0 ? (
          <EmptyState
            title="Nothing to review"
            description="No user-day in this period reached High or Critical."
          />
        ) : (
          <ul className="divide-y divide-ink-500/10">
            {alerts.map((alert) => (
              <li key={`${alert.user_id}-${alert.date}`}>
                <Link
                  to={withSharedParams(`/users/${alert.user_id}`, search)}
                  className="group flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-ink-700/25"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm text-ink-100">{alert.user_id}</span>
                      {alert.is_anomaly && (
                        <span
                          title="Flagged as an anomaly by Isolation Forest"
                          className="inline-flex items-center gap-1 rounded border border-signal-400/25 bg-signal-500/10 px-1.5 text-[11px] text-signal-300"
                        >
                          <Activity className="size-3" aria-hidden />
                          Anomaly
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-ink-500">
                      {formatDay(alert.date)} · Cluster {alert.cluster_id}
                      {alert.top_pattern && <span title={alert.top_pattern}> · {alert.top_pattern}</span>}
                    </p>
                  </div>
                  <span className="tabular text-sm font-semibold text-ink-100">{formatScore(alert.risk_score)}</span>
                  <RiskBadge level={alert.risk_level} className="hidden sm:inline-flex" />
                  <ChevronRight className="size-4 text-ink-600 transition-colors group-hover:text-ink-300" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
