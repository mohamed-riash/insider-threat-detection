import { useId, useState, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type { AxisDomain } from "recharts/types/util/types";
import { ChartColumn, Table2 } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/state-views";
import { axisTick, gridStroke } from "@/components/charts/chart-theme";
import { daysBetween, formatCompact, formatDay, formatInteger, formatMonth, formatShortDay, shiftDay } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface TrendMetric<T> {
  key: string;
  label: string;
  description: string;
  color: string;
  value: (row: T) => number;
  aggregate: "mean" | "sum";
  format: (value: number) => string;
  domain?: AxisDomain;
  tickCount?: number;
  references?: { value: number; label: string }[];
}

interface ChartRow {
  date: string;
  value: number;
  weight: number;
}

// Weekends carry far fewer users than weekdays, so long daily series turn into a
// weekly sawtooth. Past this span the chart switches to Monday-based weeks.
const WEEKLY_THRESHOLD_DAYS = 120;

function weekStart(iso: string) {
  const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return shiftDay(iso, -((weekday + 6) % 7));
}

// Partial weeks at either end are dropped: a week holding only a weekend would
// read as a spike, because weekend activity looks very different from weekdays.
function toWeekly<T>(rows: T[], metric: TrendMetric<T>, getDate: (row: T) => string, getWeight: (row: T) => number) {
  const weeks = new Map<string, { total: number; weight: number; days: number }>();
  for (const row of rows) {
    const key = weekStart(getDate(row));
    const bucket = weeks.get(key) ?? { total: 0, weight: 0, days: 0 };
    const weight = getWeight(row);
    const value = metric.value(row);
    bucket.total += metric.aggregate === "mean" ? value * weight : value;
    bucket.weight += weight;
    bucket.days += 1;
    weeks.set(key, bucket);
  }
  return [...weeks]
    .filter(([, bucket]) => bucket.days === 7)
    .map(([date, { total, weight }]) => ({
      date,
      value: metric.aggregate === "mean" ? (weight ? total / weight : 0) : total,
      weight,
    }));
}

interface TrendCardProps<T> {
  title: string;
  rows: T[];
  metrics: TrendMetric<T>[];
  getDate: (row: T) => string;
  getWeight: (row: T) => number;
  weightLabel: string;
  footer?: ReactNode;
  height?: number;
}

export function TrendCard<T>({ title, rows, metrics, getDate, getWeight, weightLabel, footer, height = 288 }: TrendCardProps<T>) {
  const [metricKey, setMetricKey] = useState(metrics[0]!.key);
  const [view, setView] = useState<"chart" | "table">("chart");
  const metric = metrics.find((item) => item.key === metricKey) ?? metrics[0]!;
  const gradientId = useId().replace(/:/g, "");

  const spanDays = rows.length ? daysBetween(getDate(rows[0]!), getDate(rows[rows.length - 1]!)) : 0;
  const weekly = spanDays > WEEKLY_THRESHOLD_DAYS;
  const data: ChartRow[] = weekly
    ? toWeekly(rows, metric, getDate, getWeight)
    : rows.map((row) => ({ date: getDate(row), value: metric.value(row), weight: getWeight(row) }));
  const granularity = weekly ? "Weekly (complete weeks)" : "Daily";
  const monthly = spanDays > 120;
  const tickFormatter = monthly ? formatMonth : formatShortDay;
  // One tick per month, on the first point of each month, so labels never repeat.
  const monthTicks = monthly
    ? data.filter((row, index) => index === 0 || row.date.slice(0, 7) !== data[index - 1]!.date.slice(0, 7)).map((row) => row.date)
    : undefined;

  return (
    <Card>
      <CardHeader
        title={title}
        description={`${granularity} ${metric.description}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {metrics.length > 1 && (
              <div role="tablist" aria-label={`${title} metric`} className="flex flex-wrap rounded-lg border border-ink-500/20 bg-ink-900/40 p-0.5">
                {metrics.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={item.key === metric.key}
                    onClick={() => setMetricKey(item.key)}
                    className={cn(
                      "h-7 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors",
                      item.key === metric.key ? "bg-ink-700/60 text-ink-50" : "text-ink-400 hover:text-ink-100",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setView(view === "chart" ? "table" : "chart")}
              aria-label={view === "chart" ? "Show as table" : "Show as chart"}
              title={view === "chart" ? "Show as table" : "Show as chart"}
              className="grid size-8 place-items-center rounded-lg border border-ink-500/20 bg-ink-900/40 text-ink-400 transition-colors hover:text-ink-100"
            >
              {view === "chart" ? <Table2 className="size-4" /> : <ChartColumn className="size-4" />}
            </button>
          </div>
        }
      />
      <CardContent>
        {data.length === 0 ? (
          <EmptyState title="No data in this period" />
        ) : view === "table" ? (
          <div className="overflow-y-auto rounded-lg border border-ink-500/10" style={{ height }}>
            <table className="w-full text-sm">
              <caption className="sr-only">
                {metric.label}, {granularity.toLowerCase()}
              </caption>
              <thead className="sticky top-0 bg-surface text-xs text-ink-400">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    {weekly ? "Week of" : "Date"}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {metric.label}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {weightLabel}
                  </th>
                </tr>
              </thead>
              <tbody className="tabular divide-y divide-ink-500/10">
                {data.toReversed().map((row) => (
                  <tr key={row.date}>
                    <td className="px-3 py-1.5 text-ink-300">{formatDay(row.date)}</td>
                    <td className="px-3 py-1.5 text-right text-ink-100">{metric.format(row.value)}</td>
                    <td className="px-3 py-1.5 text-right text-ink-400">{formatInteger(row.weight)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ height }} role="img" aria-label={`${granularity} ${metric.label.toLowerCase()}, ${data.length} points`}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={metric.color} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={metric.color} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={gridStroke} />
                <XAxis
                  dataKey="date"
                  tickFormatter={tickFormatter}
                  ticks={monthTicks}
                  tick={axisTick}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={36}
                  tickMargin={8}
                />
                <YAxis
                  domain={metric.domain ?? [0, "auto"]}
                  allowDecimals={false}
                  tickCount={metric.tickCount ?? 5}
                  tick={axisTick}
                  tickLine={false}
                  axisLine={false}
                  width={52}
                  tickFormatter={(value: number) => (Math.abs(value) >= 10_000 ? formatCompact(value) : formatInteger(value))}
                />
                {metric.references?.map((reference) => (
                  <ReferenceLine
                    key={reference.value}
                    y={reference.value}
                    stroke="rgb(235 230 219 / 0.35)"
                    strokeDasharray="4 4"
                    ifOverflow="extendDomain"
                    label={{ value: reference.label, position: "insideTopRight", fill: "#958e80", fontSize: 10 }}
                  />
                ))}
                <Tooltip
                  cursor={{ stroke: "rgb(235 230 219 / 0.45)", strokeWidth: 1 }}
                  content={(props) => <TrendTooltip {...props} metric={metric} weekly={weekly} weightLabel={weightLabel} />}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  name={metric.label}
                  stroke={metric.color}
                  strokeWidth={2}
                  fill={`url(#${gradientId})`}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: "#0c0b0a" }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
        {footer}
      </CardContent>
    </Card>
  );
}

function TrendTooltip<T>({
  active,
  payload,
  metric,
  weekly,
  weightLabel,
}: TooltipContentProps & { metric: TrendMetric<T>; weekly: boolean; weightLabel: string }) {
  const row = payload?.[0]?.payload as ChartRow | undefined;
  if (!active || !row) return null;

  return (
    <div className="panel panel-solid rounded-lg px-3 py-2 text-xs shadow-lg">
      <p className="text-ink-400">{weekly ? `Week of ${formatDay(row.date)}` : formatDay(row.date)}</p>
      <p className="mt-1 flex items-center gap-2">
        <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: metric.color }} aria-hidden />
        <span className="tabular text-sm font-semibold text-ink-50">{metric.format(row.value)}</span>
        <span className="text-ink-400">{metric.label.toLowerCase()}</span>
      </p>
      <p className="tabular mt-0.5 text-ink-500">
        {formatInteger(row.weight)} {weightLabel.toLowerCase()}
      </p>
    </div>
  );
}
