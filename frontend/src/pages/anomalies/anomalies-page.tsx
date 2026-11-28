import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { createColumnHelper } from "@tanstack/react-table";
import { Activity, CalendarDays, CircleCheck, Percent, ShieldQuestion, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAnomalyList, useAnomalySummary } from "@/api/queries";
import { ANOMALY_COLOR, NEUTRAL_BAR, axisTick, cursorFill, gridStroke } from "@/components/charts/chart-theme";
import { TrendCard, type TrendMetric } from "@/components/charts/trend-card";
import { DataTable, tableFeatureSet, type SortState } from "@/components/data-table";
import { ExportButton } from "@/components/export-button";
import { FilterBar, SearchField, SelectField, SwitchField, ToggleChips } from "@/components/filters";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { withSharedParams } from "@/components/layout/navigation";
import { Page, QueryContent } from "@/components/page-shell";
import { Pagination } from "@/components/pagination";
import { PeriodToolbar } from "@/components/period-toolbar";
import { RiskBadge } from "@/components/risk-badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useDateRange } from "@/hooks/use-date-range";
import { useUrlParams } from "@/hooks/use-url-params";
import { formatCompact, formatDay, formatInteger, formatPercent, formatScore } from "@/lib/format";
import { RISK_LEVELS, riskStyles } from "@/lib/risk";
import type { AnomalyRecord, AnomalySort, AnomalySummaryResponse, RiskLevel } from "@/types/api";

type TimelineRow = AnomalySummaryResponse["timeline"][number];

const TIMELINE_METRICS: TrendMetric<TimelineRow>[] = [
  {
    key: "count",
    label: "Anomaly days",
    description: "user-days flagged as anomalies",
    color: ANOMALY_COLOR,
    value: (row) => row.anomaly_days,
    aggregate: "sum",
    format: formatInteger,
  },
  {
    key: "rate",
    label: "Anomaly rate",
    description: "share of active user-days flagged, in %",
    color: ANOMALY_COLOR,
    value: (row) => row.anomaly_rate_percent,
    aggregate: "mean",
    format: (value) => `${value.toFixed(2)}%`,
  },
];

const CLUSTERS = ["0", "1", "2", "3", "4", "5", "6", "7"] as const;
const SORTS: AnomalySort[] = ["anomaly_score", "date", "risk_score", "user_id"];
const PAGE_SIZE = 20;
const column = createColumnHelper<typeof tableFeatureSet, AnomalyRecord>();

export function AnomaliesPage() {
  const { range } = useDateRange();
  const summary = useAnomalySummary(range);

  return (
    <Page>
      <PeriodToolbar
        period={summary.data?.period}
        fetching={summary.isFetching}
        onRefresh={() => void summary.refetch()}
        note="An anomaly is a statistically unusual day according to Isolation Forest. It is one input to the risk score, not a risk level on its own."
      />
      <QueryContent {...summary}>
        {(data) => (
          <>
            <KpiGrid label="Anomaly indicators">
              <KpiCard label="Total user-days" value={formatInteger(data.kpis.total_user_days)} icon={CalendarDays} hint="Analysed in this period" />
              <KpiCard label="Anomaly days" value={formatInteger(data.kpis.anomaly_days)} icon={Activity} tone="anomaly" hint="Flagged by Isolation Forest" />
              <KpiCard
                label="Anomaly rate"
                value={formatPercent(data.kpis.anomaly_rate_percent, 2)}
                icon={Percent}
                tone="anomaly"
                hint="Isolation Forest contamination is set to 1%"
              />
              <KpiCard label="Normal days" value={formatInteger(data.kpis.normal_days)} icon={CircleCheck} tone="low" hint="Not flagged" />
              <KpiCard
                label="Users with anomalies"
                value={formatInteger(data.kpis.users_with_anomalies)}
                icon={Users}
                hint={`${formatInteger(data.kpis.anomalies_not_high_risk)} anomaly days stayed below High risk`}
              />
            </KpiGrid>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <div className="min-w-0 xl:col-span-2">
                <ScoreHistogramCard data={data} />
              </div>
              <AnomalyVsRiskCard rows={data.by_risk_level} total={data.kpis.anomaly_days} />
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <div className="min-w-0 xl:col-span-2">
                <TrendCard
                  title="Anomaly timeline"
                  rows={data.timeline}
                  metrics={TIMELINE_METRICS}
                  getDate={(row) => row.date}
                  getWeight={(row) => row.user_days}
                  weightLabel="User-days"
                />
              </div>
              <ClusterRateCard rows={data.by_cluster} />
            </div>

            <TopAnomalousUsersCard users={data.top_users} />
          </>
        )}
      </QueryContent>
      <AnomalyTable />
    </Page>
  );
}

function ScoreHistogramCard({ data }: { data: AnomalySummaryResponse }) {
  const [logScale, setLogScale] = useState(true);
  // A log axis cannot show zero, so empty bins become gaps instead of bars.
  const rows = data.histogram.map((bin) => ({
    ...bin,
    mid: (bin.bin_start + bin.bin_end) / 2,
    normal_bar: logScale && bin.normal === 0 ? null : bin.normal,
    anomaly_bar: logScale && bin.anomaly === 0 ? null : bin.anomaly,
  }));
  const boundary = data.kpis.decision_boundary;

  return (
    <Card>
      <CardHeader
        title="Anomaly score distribution"
        description="Isolation Forest score per user-day. Lower scores are more unusual."
        action={<SwitchField label="Log scale" checked={logScale} onChange={setLogScale} />}
      />
      <CardContent>
        <div className="h-72" role="img" aria-label="Histogram of anomaly scores split into normal and anomaly days">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -4 }} barCategoryGap={1} barGap={0}>
              <CartesianGrid vertical={false} stroke={gridStroke} />
              <XAxis
                dataKey="mid"
                type="number"
                domain={["dataMin", "dataMax"]}
                tickFormatter={(value: number) => value.toFixed(2)}
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                tickCount={8}
              />
              <YAxis
                scale={logScale ? "log" : "auto"}
                domain={logScale ? [1, "auto"] : [0, "auto"]}
                allowDataOverflow
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                width={56}
                tickFormatter={(value: number) => formatCompact(value)}
              />
              {boundary !== null && (
                <ReferenceLine
                  x={boundary}
                  stroke="rgb(226 232 240 / 0.55)"
                  strokeDasharray="4 4"
                  label={{ value: "decision boundary", position: "insideTopRight", fill: "#94a3b8", fontSize: 10 }}
                />
              )}
              <Tooltip
                cursor={{ fill: cursorFill }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as (typeof rows)[number] | undefined;
                  if (!active || !row) return null;
                  return (
                    <div className="glass glass-strong rounded-lg px-3 py-2 text-xs">
                      <p className="tabular text-slate-400">
                        Score {row.bin_start.toFixed(3)} to {row.bin_end.toFixed(3)}
                      </p>
                      <TooltipRow color={ANOMALY_COLOR} value={formatInteger(row.anomaly)} label="anomaly days" />
                      <TooltipRow color={NEUTRAL_BAR} value={formatInteger(row.normal)} label="normal days" />
                    </div>
                  );
                }}
              />
              <Legend
                verticalAlign="bottom"
                height={28}
                iconType="square"
                iconSize={10}
                formatter={(value) => <span className="text-xs text-slate-400">{value}</span>}
              />
              <Bar dataKey="normal_bar" name="Normal" fill={NEUTRAL_BAR} radius={[2, 2, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="anomaly_bar" name="Anomaly" fill={ANOMALY_COLOR} radius={[2, 2, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

function TooltipRow({ color, value, label }: { color: string; value: string; label: string }) {
  return (
    <p className="mt-1 flex items-center gap-2">
      <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      <span className="tabular text-sm font-semibold text-slate-50">{value}</span>
      <span className="text-slate-400">{label}</span>
    </p>
  );
}

function AnomalyVsRiskCard({ rows, total }: { rows: AnomalySummaryResponse["by_risk_level"]; total: number }) {
  return (
    <Card>
      <CardHeader title="Anomaly is not risk" description="Risk level of the days that Isolation Forest flagged" />
      <CardContent>
        <ul className="space-y-3.5">
          {rows.map((row) => {
            const share = total ? (row.anomaly / total) * 100 : 0;
            const levelDays = row.anomaly + row.normal;
            const { icon: Icon, color, bar } = riskStyles[row.risk_level];
            return (
              <li key={row.risk_level} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5">
                <span className="flex items-center gap-2 text-sm text-slate-200">
                  <Icon className="size-4" style={{ color }} aria-hidden />
                  {row.risk_level}
                </span>
                <span className="tabular text-sm">
                  <span className="font-semibold text-slate-100">{formatInteger(row.anomaly)}</span>
                  <span className="ml-2 inline-block w-14 text-right text-slate-500">{formatPercent(share)}</span>
                </span>
                <div className="col-span-2 h-1 overflow-hidden rounded-full bg-slate-700/40">
                  <div className={`h-full rounded-full ${bar}`} style={{ width: `${share}%` }} />
                </div>
                <span className="col-span-2 text-xs text-slate-500">
                  {levelDays ? `${formatPercent((row.anomaly / levelDays) * 100)} of all ${row.risk_level} days are anomalies` : `No ${row.risk_level} days`}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-5 border-t border-slate-500/10 pt-4 text-xs leading-relaxed text-slate-500">
          Anomaly severity is 40% of the daily risk score. An unusual day without behavioural deviation or a risky
          association pattern can stay at Moderate.
        </p>
      </CardContent>
    </Card>
  );
}

function ClusterRateCard({ rows }: { rows: AnomalySummaryResponse["by_cluster"] }) {
  return (
    <Card>
      <CardHeader title="Anomaly rate by cluster" description="Share of each behavioural cluster's days flagged" />
      <CardContent>
        <div className="h-72" role="img" aria-label="Anomaly rate per cluster">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barCategoryGap={4}>
              <CartesianGrid horizontal={false} stroke={gridStroke} />
              <XAxis type="number" tick={axisTick} tickLine={false} axisLine={false} tickFormatter={(value: number) => `${value}%`} />
              <YAxis
                type="category"
                dataKey="cluster_id"
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                width={72}
                tickFormatter={(value: number) => `Cluster ${value}`}
              />
              <Tooltip
                cursor={{ fill: cursorFill }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as AnomalySummaryResponse["by_cluster"][number] | undefined;
                  if (!active || !row) return null;
                  return (
                    <div className="glass glass-strong rounded-lg px-3 py-2 text-xs">
                      <p className="text-slate-400">Cluster {row.cluster_id}</p>
                      <TooltipRow color={ANOMALY_COLOR} value={formatPercent(row.anomaly_rate_percent)} label="anomaly rate" />
                      <p className="tabular mt-0.5 text-slate-500">
                        {formatInteger(row.anomaly_days)} of {formatInteger(row.user_days)} days
                      </p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="anomaly_rate_percent" fill={ANOMALY_COLOR} radius={[0, 4, 4, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

function TopAnomalousUsersCard({ users }: { users: AnomalySummaryResponse["top_users"] }) {
  const { search } = useLocation();
  return (
    <Card>
      <CardHeader title="Top anomalous users" description="Users with the most anomaly days in the period" />
      <CardContent className="px-0 pb-2">
        <div className="overflow-x-auto">
          <table className="w-full min-w-180 text-sm">
            <thead>
              <tr className="border-b border-slate-500/10 text-xs text-slate-400">
                <th scope="col" className="py-2.5 pr-3 pl-5 text-left font-medium">User ID</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Anomaly days</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Observed days</th>
                <th scope="col" className="px-3 py-2.5 text-left font-medium">Share of days</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Lowest score</th>
                <th scope="col" className="py-2.5 pr-5 pl-3 text-left font-medium">User risk</th>
              </tr>
            </thead>
            <tbody className="tabular divide-y divide-slate-500/10">
              {users.map((user) => (
                <tr key={user.user_id} className="hover:bg-slate-700/20">
                  <td className="py-2.5 pr-3 pl-5">
                    <Link to={withSharedParams(`/users/${user.user_id}`, search)} className="font-mono text-slate-100 hover:text-cyan-300">
                      {user.user_id}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-100">{formatInteger(user.anomaly_days)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-400">{formatInteger(user.observed_days)}</td>
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-2">
                      <span className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-700/40">
                        <span className="block h-full rounded-full" style={{ width: `${user.anomaly_rate_percent}%`, backgroundColor: ANOMALY_COLOR }} />
                      </span>
                      <span className="text-xs text-slate-400">{formatPercent(user.anomaly_rate_percent)}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{user.lowest_score.toFixed(3)}</td>
                  <td className="py-2.5 pr-5 pl-3">
                    <span className="inline-flex items-center gap-2">
                      <RiskBadge level={user.risk_level} />
                      <span className="text-xs text-slate-400">{formatScore(user.risk_score)}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function AnomalyTable() {
  const url = useUrlParams();
  const navigate = useNavigate();
  const { search: locationSearch } = useLocation();
  const { range } = useDateRange();

  const search = url.getString("search");
  const levels = url.getList("risk_level", RISK_LEVELS);
  const cluster = url.getChoice<(typeof CLUSTERS)[number] | "">("cluster_id", CLUSTERS, "");
  const sort: SortState & { by: AnomalySort } = {
    by: url.getChoice("sort_by", SORTS, "anomaly_score"),
    dir: url.getChoice("sort_dir", ["asc", "desc"], "asc"),
  };
  const page = url.getPage();
  const filters = {
    search,
    risk_level: levels.length ? levels : undefined,
    cluster_id: cluster === "" ? undefined : Number(cluster),
  };
  const query = useAnomalyList({ ...range, ...filters, page, page_size: PAGE_SIZE, sort_by: sort.by, sort_dir: sort.dir });

  const columns = useMemo(
    () => [
      column.accessor("user_id", {
        header: "User ID",
        meta: { sortKey: "user_id" },
        cell: (info) => <span className="font-mono text-slate-100">{info.getValue()}</span>,
      }),
      column.accessor("date", {
        header: "Date",
        meta: { sortKey: "date" },
        cell: (info) => formatDay(info.getValue()),
      }),
      column.accessor("anomaly_score", {
        header: "Anomaly score",
        meta: { sortKey: "anomaly_score", align: "right" },
        cell: (info) => <span className="text-violet-200">{info.getValue().toFixed(4)}</span>,
      }),
      column.accessor("severity", {
        header: "Severity",
        meta: { align: "right" },
        cell: (info) => formatScore(info.getValue()),
      }),
      column.accessor("risk_score", {
        header: "Risk score",
        meta: { sortKey: "risk_score", align: "right" },
        cell: (info) => <span className="font-semibold text-slate-100">{formatScore(info.getValue())}</span>,
      }),
      column.accessor("risk_level", { header: "Risk level", cell: (info) => <RiskBadge level={info.getValue()} /> }),
      column.accessor("cluster_id", { header: "Cluster", meta: { align: "right" }, cell: (info) => info.getValue() }),
      column.accessor("top_pattern", {
        header: "Pattern",
        meta: { className: "max-w-64 truncate text-slate-400" },
        cell: (info) => <span title={info.getValue() ?? undefined}>{info.getValue() ?? "—"}</span>,
      }),
    ],
    [],
  );

  return (
    <Card>
      <CardHeader
        title="Anomaly records"
        description="Every user-day flagged as an anomaly in the period. Most unusual first by default."
        action={<ExportButton dataset="anomalies" params={{ ...range, ...filters }} />}
      />
      <FilterBar className="mt-4">
        <SearchField
          value={search}
          onChange={(value) => url.update({ search: value })}
          placeholder="User ID…"
          label="Filter anomalies by user ID"
          className="w-40"
          uppercase
        />
        <ToggleChips<RiskLevel>
          label="Risk"
          options={RISK_LEVELS.map((level) => ({ value: level, label: level }))}
          selected={levels}
          onChange={(selected) => url.update({ risk_level: selected })}
        />
        <SelectField<(typeof CLUSTERS)[number]>
          label="Cluster"
          value={cluster}
          onChange={(value) => url.update({ cluster_id: value })}
          placeholder="All"
          options={CLUSTERS.map((id) => ({ value: id, label: `Cluster ${id}` }))}
        />
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldQuestion className="size-3.5" aria-hidden />
          Click a row to open the user
        </span>
      </FilterBar>
      <DataTable
        caption="Anomaly records"
        columns={columns}
        data={query.data?.items}
        getRowId={(row) => `${row.user_id}-${row.date}`}
        sort={sort}
        onSortChange={(key) => {
          const by = key as AnomalySort;
          const dir = sort.by === by ? (sort.dir === "asc" ? "desc" : "asc") : by === "anomaly_score" || by === "user_id" ? "asc" : "desc";
          url.update({ sort_by: by, sort_dir: dir });
        }}
        loading={query.isPending}
        stale={query.isPlaceholderData}
        minWidth={980}
        onRowClick={(row) => navigate(withSharedParams(`/users/${row.user_id}`, locationSearch))}
        emptyTitle="No anomalies match these filters"
      />
      <Pagination
        pagination={query.data?.pagination}
        onPageChange={(next) => url.update({ page: next }, { resetPage: false })}
        label="anomaly days"
      />
    </Card>
  );
}
