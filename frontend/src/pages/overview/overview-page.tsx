import { Activity, CalendarDays, OctagonAlert, TriangleAlert, Users } from "lucide-react";
import { Link, useLocation } from "react-router";
import { useOverview, useRadar } from "@/api/queries";
import { RISK_TIMELINE_METRICS } from "@/components/charts/risk-metrics";
import { TrendCard } from "@/components/charts/trend-card";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { withSharedParams } from "@/components/layout/navigation";
import { LevelBreakdown, ThresholdNote } from "@/components/level-breakdown";
import { Page, QueryContent } from "@/components/page-shell";
import { PeriodToolbar } from "@/components/period-toolbar";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useDateRange } from "@/hooks/use-date-range";
import { formatDay, formatInteger, formatPercent } from "@/lib/format";
import type { OverviewResponse } from "@/types/api";
import { RecentAlertsCard } from "./recent-alerts-card";
import { Seismograph } from "./seismograph";
import { ThreatRadar } from "./threat-radar";
import { TopRiskUsersCard } from "./top-risk-users-card";

export function OverviewPage() {
  const { range } = useDateRange();
  const { search } = useLocation();
  const overview = useOverview(range);
  const everything = useOverview({});
  const radar = useRadar();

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
      <section className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {everything.data ? <Headline data={everything.data} riskLink={link("/risk", { risk_level: "Critical" })} /> : <HeadlineSkeleton />}
        <ThreatRadar users={radar.data?.items} />
      </section>

      {everything.data ? <Seismograph timeline={everything.data.timeline} /> : <Skeleton className="h-85 w-full" />}

      <PeriodToolbar period={overview.data?.period} fetching={overview.isFetching} onRefresh={() => void overview.refetch()} />

      <QueryContent {...overview}>
        {(data) => (
          <>
            <KpiGrid label="Key indicators">
              <KpiCard
                label="People"
                value={formatInteger(data.kpis.total_users)}
                icon={Users}
                hint={`Active in the period, of ${formatInteger(data.kpis.assessed_users)} assessed`}
                to={link("/users")}
              />
              <KpiCard
                label="User-days"
                value={formatInteger(data.kpis.total_user_days)}
                icon={CalendarDays}
                hint="Days of activity analysed"
                to={link("/analytics")}
              />
              <KpiCard
                label="Anomalies"
                value={formatInteger(data.kpis.anomaly_days)}
                icon={Activity}
                tone="anomaly"
                hint={`${formatPercent(data.kpis.anomaly_rate_percent, 2)} of user-days`}
                to={link("/anomalies")}
              />
              <KpiCard
                label="High risk"
                value={formatInteger(data.kpis.high_risk_users)}
                icon={TriangleAlert}
                tone="high"
                hint="People with a score of 50–75"
                to={link("/risk", { risk_level: "High" })}
              />
              <KpiCard
                label="Critical"
                value={formatInteger(data.kpis.critical_risk_users)}
                icon={OctagonAlert}
                tone="critical"
                hint="People with a score of 75 or more"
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
                <CardHeader title="Risk distribution" description={`Daily level across ${formatInteger(data.kpis.total_user_days)} user-days`} />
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

function Headline({ data, riskLink }: { data: OverviewResponse; riskLink: string }) {
  const { kpis, period } = data;
  const flaggedShare = ((kpis.high_risk_days + kpis.critical_risk_days) / kpis.total_user_days) * 100;

  return (
    <div className="min-w-0">
      <p className="kicker flex items-center gap-3 text-ink-500">
        <span className="h-px w-8 bg-accent" aria-hidden />
        Briefing · data through {formatDay(period.dataset_end_date)}
      </p>
      <h1 className="mt-6 font-display text-[44px] leading-[1.02] tracking-[-0.015em] text-ink-50 sm:text-[64px] xl:text-[76px]">
        <span className="text-risk-critical">{numberWord(kpis.critical_risk_users)}</span> people are critical.{" "}
        <span className="text-risk-high">{numberWord(kpis.high_risk_users)}</span> more are running{" "}
        <em className="text-ink-300">hot.</em>
      </h1>
      <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-ink-400">
        The Risk Engine read {formatInteger(kpis.total_user_days)} working days from {formatInteger(kpis.assessed_users)} employees.{" "}
        {formatPercent(flaggedShare)} of those days crossed into High or Critical, and Isolation Forest set aside{" "}
        {formatInteger(kpis.anomaly_days)} as unlike anything else.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link
          to={riskLink}
          className="group inline-flex items-center gap-2 border-b border-accent pb-1 text-sm text-ink-50 transition-colors hover:text-accent"
        >
          Review the critical cases
          <span className="transition-transform group-hover:translate-x-1" aria-hidden>
            →
          </span>
        </Link>
        <p className="kicker text-ink-600">
          Press <kbd className="text-ink-400">/</kbd> to find anyone
        </p>
      </div>
    </div>
  );
}

const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];

function numberWord(value: number) {
  return WORDS[value] ?? formatInteger(value);
}

function HeadlineSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-3 w-56" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-4/5" />
      <Skeleton className="h-4 w-96" />
    </div>
  );
}
