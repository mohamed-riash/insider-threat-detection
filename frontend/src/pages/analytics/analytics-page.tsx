import { Mail, Usb, FileText, LogIn } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useActivity } from "@/api/queries";
import { CATEGORICAL, axisTick, cursorFill, gridStroke } from "@/components/charts/chart-theme";
import { TrendCard, type TrendMetric } from "@/components/charts/trend-card";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { Page, QueryContent } from "@/components/page-shell";
import { PeriodToolbar } from "@/components/period-toolbar";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useDateRange } from "@/hooks/use-date-range";
import { formatCompact, formatInteger, formatPercent } from "@/lib/format";
import type { ActivityResponse } from "@/types/api";

type DailyRow = ActivityResponse["daily"][number];

const SOURCE_META = {
  logon: { label: "Logon", icon: LogIn, hourlyKey: "logon", color: CATEGORICAL[0]! },
  usb: { label: "USB", icon: Usb, hourlyKey: "device", color: CATEGORICAL[1]! },
  file: { label: "File copy", icon: FileText, hourlyKey: "file", color: CATEGORICAL[2]! },
  email: { label: "Email", icon: Mail, hourlyKey: "email", color: CATEGORICAL[3]! },
} as const;

type Source = keyof typeof SOURCE_META;
const SOURCES = Object.keys(SOURCE_META) as Source[];

const TREND_METRICS: TrendMetric<DailyRow>[] = [
  ["login_count", "Logons", "logons per day"],
  ["after_hours_login", "After-hours logons", "logons outside working hours"],
  ["usb_connect_count", "USB", "USB device connections"],
  ["file_copy_count", "File copies", "files copied to removable media"],
  ["email_count", "Emails", "emails sent"],
  ["external_email_count", "External emails", "emails to external recipients"],
  ["total_attachments", "Attachments", "email attachments sent"],
].map(([key, label, description]) => ({
  key: key!,
  label: label!,
  description: `total ${description}`,
  color: "#22d3ee",
  value: (row: DailyRow) => Number(row[key!]),
  aggregate: "sum" as const,
  format: formatInteger,
}));

const HEAT_RAMP = ["#0f172a", "#0e3d7e", "#1757ac", "#2370cd", "#338ced", "#6aabf1", "#b6d5f8"];

export function AnalyticsPage() {
  const { range } = useDateRange();
  const activity = useActivity(range);

  return (
    <Page>
      <PeriodToolbar period={activity.data?.period} fetching={activity.isFetching} onRefresh={() => void activity.refetch()} />
      <QueryContent {...activity}>
        {(data) => (
          <>
            <KpiGrid label="Activity by source" columns={4}>
              {data.sources.map((source) => {
                const meta = SOURCE_META[source.source];
                return (
                  <KpiCard
                    key={source.source}
                    label={`${meta.label} events`}
                    value={formatCompact(source.events)}
                    icon={meta.icon}
                    hint={`${source.per_user_day.toFixed(2)} per user-day · ${formatPercent(source.after_hours_share_percent)} after hours · ${formatPercent(source.weekend_share_percent)} at weekends`}
                  />
                );
              })}
            </KpiGrid>

            <TrendCard
              title="Activity over time"
              rows={data.daily}
              metrics={TREND_METRICS}
              getDate={(row) => row.date}
              getWeight={(row) => row.active_users}
              weightLabel="User-days"
            />

            {data.hourly && (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 [&>*]:min-w-0">
                <HourlyCard hourly={data.hourly} />
                <WeekdayHourHeatmap hourly={data.hourly} />
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 [&>*]:min-w-0">
              <OffHoursCard sources={data.sources} />
              <WeekdayProfileCard rows={data.weekday_profile} />
            </div>

            <DistributionsCard distributions={data.distributions} />
            <FeatureSummaryCard rows={data.feature_summary} />
          </>
        )}
      </QueryContent>
    </Page>
  );
}

function HourlyCard({ hourly }: { hourly: NonNullable<ActivityResponse["hourly"]> }) {
  const totals = Object.fromEntries(
    SOURCES.map((source) => [source, hourly.by_hour.reduce((sum, row) => sum + (row[SOURCE_META[source].hourlyKey] ?? 0), 0)]),
  ) as Record<Source, number>;
  const data = hourly.by_hour.map((row) => ({
    hour: row.hour,
    ...Object.fromEntries(
      SOURCES.map((source) => [source, totals[source] ? ((row[SOURCE_META[source].hourlyKey] ?? 0) / totals[source]) * 100 : 0]),
    ),
  }));

  return (
    <Card>
      <CardHeader
        title="Hourly activity"
        description="Share of each source's events by hour of day, so sources of different volume can be compared. Full dataset."
      />
      <CardContent>
        <div className="h-72" role="img" aria-label="Line chart of the share of events per hour for logon, USB, file and email">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
              <CartesianGrid vertical={false} stroke={gridStroke} />
              <XAxis dataKey="hour" tick={axisTick} tickLine={false} axisLine={false} tickFormatter={(hour: number) => `${hour}:00`} interval={2} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} width={44} tickFormatter={(value: number) => `${value}%`} />
              <Tooltip
                cursor={{ stroke: "rgb(148 163 184 / 0.45)" }}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  return (
                    <div className="glass glass-strong rounded-lg px-3 py-2 text-xs">
                      <p className="text-slate-400">
                        {String(label).padStart(2, "0")}:00 – {String(label).padStart(2, "0")}:59
                      </p>
                      {SOURCES.map((source) => {
                        const value = (payload[0]?.payload as Record<string, number>)[source] ?? 0;
                        return (
                          <p key={source} className="mt-1 flex items-center gap-2">
                            <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: SOURCE_META[source].color }} aria-hidden />
                            <span className="tabular w-12 font-semibold text-slate-50">{value.toFixed(1)}%</span>
                            <span className="text-slate-400">{SOURCE_META[source].label}</span>
                          </p>
                        );
                      })}
                    </div>
                  );
                }}
              />
              <Legend verticalAlign="bottom" height={28} iconType="plainline" formatter={(value) => <span className="text-xs text-slate-400">{value}</span>} />
              {SOURCES.map((source) => (
                <Line
                  key={source}
                  type="monotone"
                  dataKey={source}
                  name={SOURCE_META[source].label}
                  stroke={SOURCE_META[source].color}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, stroke: "#111827", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

function WeekdayHourHeatmap({ hourly }: { hourly: NonNullable<ActivityResponse["hourly"]> }) {
  const max = Math.max(...hourly.weekday_hour.flatMap((row) => row.hours), 1);
  const shade = (value: number) => {
    if (value === 0) return HEAT_RAMP[0]!;
    // Square-root scale so the quiet night hours are still distinguishable.
    const index = Math.min(HEAT_RAMP.length - 1, 1 + Math.floor(Math.sqrt(value / max) * (HEAT_RAMP.length - 1)));
    return HEAT_RAMP[index]!;
  };

  return (
    <Card>
      <CardHeader
        title="When activity happens"
        description="All logon, USB, file and email events by weekday and hour. Darker is quieter. Full dataset."
      />
      <CardContent>
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-140 table-fixed border-separate border-spacing-0.5 text-[10px]">
            <caption className="sr-only">Events per weekday and hour</caption>
            <thead>
              <tr>
                <th scope="col" className="w-10" />
                {Array.from({ length: 24 }, (_, hour) => (
                  <th key={hour} scope="col" className="font-normal text-slate-500">
                    {hour % 3 === 0 ? hour : ""}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {hourly.weekday_hour.map((row) => (
                <tr key={row.weekday}>
                  <th scope="row" className="pr-1 text-left font-normal text-slate-400">
                    {row.weekday}
                  </th>
                  {row.hours.map((value, hour) => (
                    <td
                      key={hour}
                      title={`${row.weekday} ${String(hour).padStart(2, "0")}:00 · ${formatInteger(value)} events`}
                      className="h-7 rounded-sm"
                      style={{ backgroundColor: shade(value) }}
                    >
                      <span className="sr-only">{formatInteger(value)}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
          <span>Fewer</span>
          {HEAT_RAMP.slice(1).map((color) => (
            <span key={color} className="h-2.5 w-5 rounded-sm" style={{ backgroundColor: color }} aria-hidden />
          ))}
          <span>More events</span>
          <span className="ml-auto tabular">Peak {formatInteger(max)} events in one hour slot</span>
        </div>
      </CardContent>
    </Card>
  );
}

function OffHoursCard({ sources }: { sources: ActivityResponse["sources"] }) {
  const data = sources.map((source) => ({
    source: SOURCE_META[source.source].label,
    after_hours: source.after_hours_share_percent,
    weekend: source.weekend_share_percent,
  }));
  const colors = { after_hours: CATEGORICAL[0]!, weekend: CATEGORICAL[2]! };

  return (
    <Card>
      <CardHeader title="After-hours and weekend activity" description="Share of each source's events outside working hours and at weekends" />
      <CardContent>
        <div className="h-64" role="img" aria-label="Grouped bars of after-hours and weekend share per source">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: -8 }} barGap={2} barCategoryGap="28%">
              <CartesianGrid vertical={false} stroke={gridStroke} />
              <XAxis dataKey="source" tick={axisTick} tickLine={false} axisLine={false} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} width={44} tickFormatter={(value: number) => `${value}%`} />
              <Tooltip
                cursor={{ fill: cursorFill }}
                content={({ active, payload, label }) => {
                  const row = payload?.[0]?.payload as (typeof data)[number] | undefined;
                  if (!active || !row) return null;
                  return (
                    <div className="glass glass-strong rounded-lg px-3 py-2 text-xs">
                      <p className="text-slate-400">{label}</p>
                      <p className="mt-1 flex items-center gap-2">
                        <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: colors.after_hours }} aria-hidden />
                        <span className="tabular font-semibold text-slate-50">{formatPercent(row.after_hours)}</span>
                        <span className="text-slate-400">after hours</span>
                      </p>
                      <p className="mt-1 flex items-center gap-2">
                        <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: colors.weekend }} aria-hidden />
                        <span className="tabular font-semibold text-slate-50">{formatPercent(row.weekend)}</span>
                        <span className="text-slate-400">at weekends</span>
                      </p>
                    </div>
                  );
                }}
              />
              <Legend verticalAlign="bottom" height={28} iconType="square" iconSize={10} formatter={(value) => <span className="text-xs text-slate-400">{value}</span>} />
              <Bar dataKey="after_hours" name="After hours" fill={colors.after_hours} radius={[4, 4, 0, 0]} isAnimationActive={false}
                label={{ position: "top", fill: "#cbd5e1", fontSize: 10, formatter: (value: unknown) => `${Number(value).toFixed(1)}%` }} />
              <Bar dataKey="weekend" name="Weekend" fill={colors.weekend} radius={[4, 4, 0, 0]} isAnimationActive={false}
                label={{ position: "top", fill: "#cbd5e1", fontSize: 10, formatter: (value: unknown) => `${Number(value).toFixed(1)}%` }} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

function WeekdayProfileCard({ rows }: { rows: ActivityResponse["weekday_profile"] }) {
  return (
    <Card>
      <CardHeader title="Activity by weekday" description="Average events per user-day on each weekday" />
      <CardContent className="grid grid-cols-2 gap-x-6 gap-y-5">
        {SOURCES.map((source) => {
          const key = `${source}_events` as const;
          const data = rows.map((row) => ({ weekday: row.weekday, value: row.user_days ? row[key] / row.user_days : 0, days: row.user_days }));
          return (
            <div key={source}>
              <p className="text-xs font-medium text-slate-300">{SOURCE_META[source].label}</p>
              <div className="mt-1 h-28" role="img" aria-label={`${SOURCE_META[source].label} events per user-day by weekday`}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: -12 }} barCategoryGap={3}>
                    <XAxis dataKey="weekday" tick={{ ...axisTick, fontSize: 10 }} tickLine={false} axisLine={false} interval={0} />
                    <YAxis tick={{ ...axisTick, fontSize: 10 }} tickLine={false} axisLine={false} width={40} tickCount={3} tickFormatter={(value: number) => formatCompact(value)} />
                    <Tooltip
                      cursor={{ fill: cursorFill }}
                      content={({ active, payload }) => {
                        const row = payload?.[0]?.payload as (typeof data)[number] | undefined;
                        if (!active || !row) return null;
                        return (
                          <div className="glass glass-strong rounded-lg px-3 py-2 text-xs">
                            <p className="text-slate-400">{row.weekday}</p>
                            <p className="tabular mt-1 font-semibold text-slate-50">{row.value.toFixed(2)} per user-day</p>
                            <p className="tabular text-slate-500">{formatInteger(row.days)} user-days</p>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="value" fill={SOURCE_META[source].color} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function DistributionsCard({ distributions }: { distributions: ActivityResponse["distributions"] }) {
  return (
    <Card>
      <CardHeader
        title="Feature distributions"
        description="How many active user-days had each count. Days with zero activity are left out and counted separately; the top 1% is grouped into the last bar."
      />
      <CardContent className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {distributions.map((distribution) => (
          <div key={distribution.feature}>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm font-medium text-slate-200">{distribution.label}</p>
              <p className="tabular text-[11px] text-slate-500">
                {formatCompact(distribution.active_days)} active · {formatCompact(distribution.zero_days)} zero days
              </p>
            </div>
            <div className="mt-2 h-36" role="img" aria-label={`Distribution of ${distribution.label} per user-day`}>
              {distribution.bins.length === 0 ? (
                <p className="grid h-full place-items-center text-xs text-slate-500">No activity in this period</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={distribution.bins} margin={{ top: 4, right: 0, bottom: 0, left: -20 }} barCategoryGap={1}>
                    <CartesianGrid vertical={false} stroke={gridStroke} />
                    <XAxis dataKey="bin_start" tick={{ ...axisTick, fontSize: 10 }} tickLine={false} axisLine={false} minTickGap={12} />
                    <YAxis tick={{ ...axisTick, fontSize: 10 }} tickLine={false} axisLine={false} width={48} tickFormatter={(value: number) => formatCompact(value)} />
                    <Tooltip
                      cursor={{ fill: cursorFill }}
                      content={({ active, payload }) => {
                        const row = payload?.[0]?.payload as (typeof distribution.bins)[number] | undefined;
                        if (!active || !row) return null;
                        const isLast = row === distribution.bins[distribution.bins.length - 1];
                        const range =
                          row.bin_start === row.bin_end ? `${row.bin_start}` : `${row.bin_start}–${row.bin_end}`;
                        return (
                          <div className="glass glass-strong rounded-lg px-3 py-2 text-xs">
                            <p className="text-slate-400">
                              {isLast ? `${row.bin_start} or more` : range} per day
                            </p>
                            <p className="tabular mt-1 font-semibold text-slate-50">{formatInteger(row.days)} user-days</p>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="days" fill="#338ced" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function FeatureSummaryCard({ rows }: { rows: ActivityResponse["feature_summary"] }) {
  return (
    <Card>
      <CardHeader title="Feature summary" description="Per user-day statistics for every behavioural feature in the period" />
      <CardContent className="px-0 pb-2">
        <div className="overflow-x-auto">
          <table className="w-full min-w-180 text-sm">
            <thead>
              <tr className="border-b border-slate-500/10 text-xs text-slate-400">
                <th scope="col" className="py-2.5 pr-3 pl-5 text-left font-medium">Feature</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Mean</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Median</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">95th percentile</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Max</th>
                <th scope="col" className="py-2.5 pr-5 pl-3 text-right font-medium">Days with activity</th>
              </tr>
            </thead>
            <tbody className="tabular divide-y divide-slate-500/10">
              {rows.map((row) => (
                <tr key={row.feature} className="hover:bg-slate-700/20">
                  <td className="py-2 pr-3 pl-5 text-slate-200">{row.label}</td>
                  <td className="px-3 py-2 text-right text-slate-300">{row.mean === null ? "—" : formatCompact(row.mean)}</td>
                  <td className="px-3 py-2 text-right text-slate-300">{row.median === null ? "—" : formatCompact(row.median)}</td>
                  <td className="px-3 py-2 text-right text-slate-300">{row.p95 === null ? "—" : formatCompact(row.p95)}</td>
                  <td className="px-3 py-2 text-right text-slate-300">{row.max === null ? "—" : formatCompact(row.max)}</td>
                  <td className="py-2 pr-5 pl-3 text-right text-slate-300">{formatPercent(row.active_day_share_percent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
