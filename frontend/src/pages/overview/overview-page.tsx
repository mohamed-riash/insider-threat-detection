import { Activity, CalendarDays, OctagonAlert, TriangleAlert, Users } from "lucide-react";
import { useLocation } from "react-router";
import { useOverview } from "@/api/queries";
import { RISK_TIMELINE_METRICS } from "@/components/charts/risk-metrics";
import { TrendCard } from "@/components/charts/trend-card";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { withSharedParams } from "@/components/layout/navigation";
import { LevelBreakdown, ThresholdNote } from "@/components/level-breakdown";
import { Page, QueryContent } from "@/components/page-shell";
import { PeriodToolbar } from "@/components/period-toolbar";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useDateRange } from "@/hooks/use-date-range";
import { formatInteger, formatPercent } from "@/lib/format";
import { RecentAlertsCard } from "./recent-alerts-card";
import { TopRiskUsersCard } from "./top-risk-users-card";

export function OverviewPage() {
  const { range } = useDateRange();
  const { search } = useLocation();
  const overview = useOverview(range);

  const link = (path: string, extra?: Record<string, string>) => {
    const target = withSharedParams(path, search);
    if (!extra) return target;
    const [pathname, query = ""] = target.split("?");
    const params = new URLSearchParams(query);
    for (const [key, value] of Object.entries(extra)) params.set(key, value);
    return `${pathname}?${params.toString()}`;
  };

  return (
    <Page>
      <PeriodToolbar
        period={overview.data?.period}
        fetching={overview.isFetching}
        onRefresh={() => void overview.refetch()}
      />
      <QueryContent {...overview}>
        {(data) => (
          <>
            <KpiGrid label="Key indicators">
              <KpiCard
                label="Total users"
                value={formatInteger(data.kpis.total_users)}
                icon={Users}
                hint={`Active in period · ${formatInteger(data.kpis.assessed_users)} assessed`}
                to={link("/users")}
              />
              <KpiCard
                label="User-days"
                value={formatInteger(data.kpis.total_user_days)}
                icon={CalendarDays}
                hint="Daily activity records analysed"
                to={link("/analytics")}
              />
              <KpiCard
                label="Anomaly days"
                value={formatInteger(data.kpis.anomaly_days)}
                icon={Activity}
                tone="anomaly"
                hint={`${formatPercent(data.kpis.anomaly_rate_percent, 2)} of user-days`}
                to={link("/anomalies")}
              />
              <KpiCard
                label="High risk users"
                value={formatInteger(data.kpis.high_risk_users)}
                icon={TriangleAlert}
                tone="high"
                hint="User score 50–75 · latest assessment"
                to={link("/risk", { risk_level: "High" })}
              />
              <KpiCard
                label="Critical risk users"
                value={formatInteger(data.kpis.critical_risk_users)}
                icon={OctagonAlert}
                tone="critical"
                hint="User score ≥ 75 · latest assessment"
                to={link("/risk", { risk_level: "Critical" })}
              />
            </KpiGrid>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <div className="min-w-0 xl:col-span-2">
                <TrendCard
                  title="Activity timeline"
                  rows={data.timeline}
                  metrics={RISK_TIMELINE_METRICS}
                  getDate={(point) => point.date}
                  getWeight={(point) => point.user_day_count}
                  weightLabel="User-days"
                />
              </div>
              <Card>
                <CardHeader
                  title="Risk distribution"
                  description={`Daily risk level across ${formatInteger(data.kpis.total_user_days)} user-days`}
                />
                <CardContent>
                  <LevelBreakdown
                    unit="user-days"
                    items={data.risk_distribution.map((item) => ({
                      risk_level: item.risk_level,
                      count: item.user_day_count,
                      percentage: item.percentage,
                    }))}
                  />
                  <ThresholdNote />
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <div className="min-w-0 xl:col-span-2">
                <TopRiskUsersCard users={data.top_risk_users} />
              </div>
              <RecentAlertsCard alerts={data.recent_alerts} />
            </div>
          </>
        )}
      </QueryContent>
    </Page>
  );
}
