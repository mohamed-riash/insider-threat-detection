import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { CalendarSearch, CircleCheckBig, Crosshair, ListOrdered, ShieldQuestion } from "lucide-react";
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useEvaluation } from "@/api/queries";
import { axisTick, COMPONENT_LABELS, cursorFill, NEUTRAL_BAR, SERIES } from "@/components/charts/chart-theme";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { withSharedParams } from "@/components/layout/navigation";
import { Page, QueryContent } from "@/components/page-shell";
import { RiskBadge } from "@/components/risk-badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { formatDay, formatInteger, formatPercent, formatScore } from "@/lib/format";
import type { EvaluationResponse } from "@/types/api";

const USED_METHOD = "Peak day (used)";

export function EvaluationPage() {
  const evaluation = useEvaluation();

  return (
    <Page>
      <QueryContent {...evaluation}>
        {(data) => (
          <>
            <Card className="p-5 text-sm text-ink-300">
              <p>
                {data.dataset} names {data.insiders} of its {formatInteger(data.users)} users as insiders, with the dates of each
                incident. The models never see these labels; they are used here only to check whether the risk scores put the
                right people and days at the top.
              </p>
            </Card>

            <KpiGrid label="Evaluation summary">
              <KpiCard
                label="User ranking AUC"
                value={data.user_level.roc_auc.toFixed(3)}
                icon={ListOrdered}
                hint="0.5 = random order, 1 = every insider first"
              />
              <KpiCard
                label="Insiders in top 50"
                value={`${atK(data, 50)} / ${data.insiders}`}
                icon={Crosshair}
                tone="high"
                hint={`Random would give about ${(50 * data.user_level.base_rate).toFixed(1)}`}
              />
              <KpiCard
                label="Insiders High or Critical"
                value={`${highOrCritical(data)} / ${data.insiders}`}
                icon={CircleCheckBig}
                hint={`${levelCount(data, "Low")} insiders still score Low`}
              />
              <KpiCard
                label="Incident-day AUC"
                value={data.day_level.roc_auc.toFixed(3)}
                icon={CalendarSearch}
                hint={`${formatInteger(data.incident_days)} incident days among ${formatInteger(data.user_days)}`}
              />
              <KpiCard
                label="Isolation Forest precision"
                value={formatPercent(data.day_level.isolation_forest_flags.precision * 100)}
                icon={ShieldQuestion}
                tone="anomaly"
                hint={`Base rate ${formatPercent(data.day_level.base_rate * 100, 2)} of user-days`}
              />
            </KpiGrid>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <ScenarioCard data={data} />
              <AggregationCard data={data} />
            </div>

            <DayLevelCard data={data} />
            <InsiderTable data={data} />
          </>
        )}
      </QueryContent>
    </Page>
  );
}

function describeOffset(days: number) {
  if (days === 0) return "Inside";
  const amount = Math.abs(days);
  return `${amount} day${amount === 1 ? "" : "s"} ${days < 0 ? "before" : "after"}`;
}

function atK(data: EvaluationResponse, k: number) {
  return data.user_level.at_k.find((row) => row.k === k)?.hits ?? 0;
}

function levelCount(data: EvaluationResponse, level: string) {
  return data.user_level.by_risk_level.find((row) => row.risk_level === level)?.insiders ?? 0;
}

function highOrCritical(data: EvaluationResponse) {
  return levelCount(data, "High") + levelCount(data, "Critical");
}

function ScenarioCard({ data }: { data: EvaluationResponse }) {
  return (
    <Card>
      <CardHeader title="By scenario" description="Where each scenario's insiders land in the user ranking (1 = highest score)" />
      <CardContent className="space-y-5">
        {data.by_scenario.map((row) => (
          <div key={row.scenario} className="border-b border-ink-500/10 pb-4 last:border-0 last:pb-0">
            <div className="flex items-baseline justify-between gap-4">
              <p className="font-medium text-ink-100">Scenario {row.scenario}</p>
              <p className="tabular text-xs text-ink-400">{row.insiders} insiders</p>
            </div>
            <p className="mt-1 text-xs text-ink-400">{row.description}</p>
            <dl className="tabular mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
              <Figure label="Median rank" value={formatInteger(row.median_rank)} />
              <Figure label="Best rank" value={formatInteger(row.best_rank)} />
              <Figure label="In top 100" value={`${row.in_top_100} / ${row.insiders}`} />
              <Figure label="Incident-day AUC" value={row.incident_day_auc.toFixed(2)} />
            </dl>
            <p className="tabular mt-2 text-xs text-ink-500">
              Peak day within a week of the incident for {row.peak_near_incident} of {row.insiders} ({row.peak_in_incident} inside it).
            </p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function Figure({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="text-ink-100">{value}</dd>
    </div>
  );
}

function AggregationCard({ data }: { data: EvaluationResponse }) {
  const rows = data.aggregation_comparison.map((row) => ({ ...row, used: row.method === USED_METHOD }));
  return (
    <Card>
      <CardHeader
        title="How a user's days become one score"
        description="ROC AUC of each way to summarise a user's daily scores. The peak day is used because incidents are short."
      />
      <CardContent>
        <div className="h-64" role="img" aria-label="ROC AUC for each user score aggregation">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 48, bottom: 0, left: 0 }} barCategoryGap={8}>
              <XAxis type="number" domain={[0.5, 1]} tick={axisTick} tickLine={false} axisLine={false} />
              <YAxis
                type="category"
                dataKey="method"
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                width={200}
                tickFormatter={(value: string) => value.replace(" (0.5 mean + 0.3 p90 + 0.2 high-day %)", "")}
              />
              <Tooltip
                cursor={{ fill: cursorFill }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as (typeof rows)[number] | undefined;
                  if (!active || !row) return null;
                  return (
                    <div className="panel panel-solid rounded-lg px-3 py-2 text-xs">
                      <p className="text-ink-400">{row.method}</p>
                      <p className="tabular mt-1 text-sm font-semibold text-ink-50">AUC {row.roc_auc.toFixed(3)}</p>
                      <p className="tabular text-ink-500">
                        {row.insiders_in_top_50} insiders in top 50 · AP {row.average_precision.toFixed(3)}
                      </p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="roc_auc" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                {rows.map((row) => (
                  <Cell key={row.method} fill={row.used ? SERIES : NEUTRAL_BAR} />
                ))}
                <LabelList
                  dataKey="roc_auc"
                  position="right"
                  formatter={(value) => Number(value).toFixed(3)}
                  className="tabular"
                  style={{ fill: "#c9c3b6", fontSize: 11 }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-3 text-xs text-ink-500">
          Measured on the same labels, so read small gaps with caution. The gap between the peak day and averaging is large.
        </p>
      </CardContent>
    </Card>
  );
}

function DayLevelCard({ data }: { data: EvaluationResponse }) {
  const { day_level: day } = data;
  const flags = [
    { label: "Isolation Forest anomalies", stats: day.isolation_forest_flags },
    { label: "High or Critical days", stats: day.high_or_critical_days },
  ];
  return (
    <Card>
      <CardHeader
        title="Day-level detection"
        description="Whether the incident days themselves stand out. This is harder: most incident days look like ordinary work."
      />
      <CardContent className="grid gap-6 md:grid-cols-2">
        <div>
          <p className="text-sm font-medium text-ink-200">ROC AUC per score component</p>
          <ul className="tabular mt-2 space-y-1 text-sm text-ink-300">
            {day.components.map((item) => (
              <li key={item.component} className="flex justify-between gap-4">
                <span>{COMPONENT_LABELS[item.component as keyof typeof COMPONENT_LABELS] ?? item.component}</span>
                <span>{item.roc_auc.toFixed(3)}</span>
              </li>
            ))}
            <li className="flex justify-between gap-4 border-t border-ink-500/10 pt-1 font-medium text-ink-100">
              <span>Daily risk score</span>
              <span>{day.roc_auc.toFixed(3)}</span>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-medium text-ink-200">Flagged days</p>
          <ul className="tabular mt-2 space-y-1 text-sm text-ink-300">
            {flags.map(({ label, stats }) => (
              <li key={label} className="flex justify-between gap-4">
                <span>{label}</span>
                <span className="text-right">
                  {formatInteger(stats.true_positives)} of {formatInteger(stats.flagged)} are incident days · recall{" "}
                  {formatPercent(stats.recall * 100)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}

function InsiderTable({ data }: { data: EvaluationResponse }) {
  const { search } = useLocation();
  return (
    <Card>
      <CardHeader
        title="Every known insider"
        description="Ranked by user risk score. The last column shows where the user's highest day falls relative to the incident dates."
      />
      <div className="overflow-x-auto px-2 pb-3">
        <table className="w-full min-w-200 text-sm">
          <caption className="sr-only">Known insiders and their rank</caption>
          <thead>
            <tr className="border-b border-ink-500/15 text-xs text-ink-400">
              {["Rank", "User", "Scenario", "Score", "Level", "Incident", "Peak day", "Peak vs incident"].map((header) => (
                <th key={header} scope="col" className="px-3 py-2.5 text-left font-medium whitespace-nowrap">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular divide-y divide-ink-500/10">
            {data.insider_ranking.map((row) => (
              <tr key={row.user_id} className="transition-colors hover:bg-ink-700/20">
                <td className="px-3 py-2 text-ink-400">{row.rank}</td>
                <td className="px-3 py-2">
                  <Link to={withSharedParams(`/users/${row.user_id}`, search)} className="font-mono text-ink-100 hover:text-signal-300">
                    {row.user_id}
                  </Link>
                </td>
                <td className="px-3 py-2 text-ink-300">{row.scenario}</td>
                <td className="px-3 py-2 text-ink-100">{formatScore(row.risk_score)}</td>
                <td className="px-3 py-2">
                  <RiskBadge level={row.risk_level} />
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-ink-400">
                  {formatDay(row.start)} – {formatDay(row.end)}
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-ink-400">{formatDay(row.peak_date)}</td>
                <td className="px-3 py-2 whitespace-nowrap text-ink-300">{describeOffset(row.peak_days_from_incident)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
