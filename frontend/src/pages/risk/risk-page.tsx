import { Activity, Gauge, OctagonAlert, TriangleAlert, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useRiskSummary } from "@/api/queries";
import { axisTick, cursorFill, gridStroke } from "@/components/charts/chart-theme";
import { RISK_TIMELINE_METRICS } from "@/components/charts/risk-metrics";
import { TrendCard } from "@/components/charts/trend-card";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { LevelBreakdown, ThresholdNote } from "@/components/level-breakdown";
import { Page, QueryContent } from "@/components/page-shell";
import { PeriodToolbar } from "@/components/period-toolbar";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { UserRiskTable } from "@/components/user-risk-table";
import { useDateRange } from "@/hooks/use-date-range";
import { formatInteger, formatScore } from "@/lib/format";
import { riskStyles } from "@/lib/risk";
import type { RiskLevel, RiskSummaryResponse } from "@/types/api";

function levelForScore(score: number): RiskLevel {
  if (score >= 75) return "Critical";
  if (score >= 50) return "High";
  if (score >= 25) return "Moderate";
  return "Low";
}

export function RiskPage() {
  const { range } = useDateRange();
  const summary = useRiskSummary(range);

  return (
    <Page>
      <PeriodToolbar
        period={summary.data?.period}
        fetching={summary.isFetching}
        onRefresh={() => void summary.refetch()}
        note="A user's score is their highest daily score. Every figure here, user counts included, follows the selected date range; the table below ranks users over the whole dataset."
      />
      <QueryContent {...summary}>
        {(data) => (
          <>
            <KpiGrid label="Risk indicators">
              <KpiCard
                label="Active users"
                value={formatInteger(data.kpis.assessed_users)}
                icon={Users}
                hint={`Average peak score ${formatScore(data.kpis.average_user_score)}`}
              />
              <KpiCard
                label="Critical users"
                value={formatInteger(data.kpis.critical_risk_users)}
                icon={OctagonAlert}
                tone="critical"
                hint="Peak day ≥ 75 in this period"
              />
              <KpiCard
                label="High risk users"
                value={formatInteger(data.kpis.high_risk_users)}
                icon={TriangleAlert}
                tone="high"
                hint="Peak day 50–75 in this period"
              />
              <KpiCard
                label="Users with flagged days"
                value={formatInteger(data.kpis.users_with_flagged_days)}
                icon={Gauge}
                hint={`${formatInteger(data.kpis.high_risk_days + data.kpis.critical_risk_days)} High or Critical user-days in period`}
              />
              <KpiCard
                label="Average daily risk"
                value={formatScore(data.kpis.average_daily_risk)}
                icon={Activity}
                hint="Mean score of every user-day in the period"
              />
            </KpiGrid>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <div className="min-w-0 xl:col-span-2">
                <TrendCard
                  title="Risk trend"
                  rows={data.timeline}
                  metrics={RISK_TIMELINE_METRICS}
                  getDate={(point) => point.date}
                  getWeight={(point) => point.user_day_count}
                  weightLabel="User-days"
                />
              </div>
              <Card>
                <CardHeader title="Users by risk level" description="Latest Risk Engine assessment per user" />
                <CardContent>
                  <LevelBreakdown items={data.user_distribution} unit="users" />
                  <ThresholdNote subject="user score" />
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <div className="min-w-0 xl:col-span-2">
                <ScoreHistogramCard bins={data.score_histogram} />
              </div>
              <Card>
                <CardHeader title="Daily risk levels" description="User-days in the selected period" />
                <CardContent>
                  <LevelBreakdown items={data.day_distribution} unit="user-days" />
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </QueryContent>

      <UserRiskTable
        title="User risk ranking"
        description="All assessed users. Click a row to open the investigation."
        defaultSort={{ by: "risk_score", dir: "desc" }}
      />
    </Page>
  );
}

function ScoreHistogramCard({ bins }: { bins: RiskSummaryResponse["score_histogram"] }) {
  const data = bins.map((bin) => ({ ...bin, label: `${bin.bin_start}–${bin.bin_end}`, level: levelForScore(bin.bin_start) }));

  return (
    <Card>
      <CardHeader
        title="User score distribution"
        description="Number of users per 5-point band of the final user score"
      />
      <CardContent>
        <div className="h-64" role="img" aria-label="Histogram of user risk scores">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap={2}>
              <CartesianGrid vertical={false} stroke={gridStroke} />
              <XAxis dataKey="bin_start" tick={axisTick} tickLine={false} axisLine={false} interval={1} />
              <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} width={44} />
              {[25, 50, 75].map((value) => (
                <ReferenceLine
                  key={value}
                  x={value}
                  stroke="rgb(235 230 219 / 0.35)"
                  strokeDasharray="4 4"
                />
              ))}
              <Tooltip
                cursor={{ fill: cursorFill }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as (typeof data)[number] | undefined;
                  if (!active || !row) return null;
                  return (
                    <div className="panel panel-solid rounded-lg px-3 py-2 text-xs">
                      <p className="text-ink-400">Score {row.label}</p>
                      <p className="tabular mt-1 text-sm font-semibold text-ink-50">{formatInteger(row.users)} users</p>
                      <p className="text-ink-500">{row.level} band</p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="users" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                {data.map((row) => (
                  <Cell key={row.bin_start} fill={riskStyles[row.level].color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-400">
          {(["Low", "Moderate", "High", "Critical"] as const).map((level) => {
            const { icon: Icon, color } = riskStyles[level];
            return (
              <span key={level} className="inline-flex items-center gap-1.5">
                <Icon className="size-3.5" style={{ color }} aria-hidden />
                {level}
              </span>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
