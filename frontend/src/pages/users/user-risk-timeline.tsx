import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ANOMALY_COLOR, axisTick, gridStroke } from "@/components/charts/chart-theme";
import { EmptyState } from "@/components/state-views";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { daysBetween, formatDay, formatMonth, formatScore, formatShortDay } from "@/lib/format";
import type { UserDay } from "@/types/api";

const LINE_COLOR = "#ebe6db";

interface UserRiskTimelineProps {
  days: UserDay[];
  onSelectDay: (date: string) => void;
}

export function UserRiskTimeline({ days, onSelectDay }: UserRiskTimelineProps) {
  const data = days.map((day) => ({ ...day, anomaly_point: day.is_anomaly ? day.risk_score : null }));
  const span = days.length ? daysBetween(days[0]!.date, days[days.length - 1]!.date) : 0;
  const anomalyCount = days.filter((day) => day.is_anomaly).length;
  const monthTicks =
    span > 120
      ? days.filter((day, index) => index === 0 || day.date.slice(0, 7) !== days[index - 1]!.date.slice(0, 7)).map((day) => day.date)
      : undefined;

  return (
    <Card>
      <CardHeader
        title="Daily risk timeline"
        description="Daily risk score with anomaly days marked. Click a point to open that day's evidence."
      />
      <CardContent>
        {days.length === 0 ? (
          <EmptyState title="No activity in this period" />
        ) : (
          <>
            <div className="h-72" role="img" aria-label={`Daily risk score for ${days.length} days, ${anomalyCount} anomaly days`}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={data}
                  margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
                  onClick={(state) => {
                    const index = Number(state?.activeTooltipIndex);
                    const day = Number.isInteger(index) ? data[index] : undefined;
                    if (day) onSelectDay(day.date);
                  }}
                  className="cursor-pointer"
                >
                  <CartesianGrid vertical={false} stroke={gridStroke} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={span > 120 ? formatMonth : formatShortDay}
                    ticks={monthTicks}
                    tick={axisTick}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={36}
                    tickMargin={8}
                  />
                  <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={axisTick} tickLine={false} axisLine={false} width={44} />
                  {[
                    { value: 25, label: "Moderate" },
                    { value: 50, label: "High" },
                    { value: 75, label: "Critical" },
                  ].map((reference) => (
                    <ReferenceLine
                      key={reference.value}
                      y={reference.value}
                      stroke="rgb(235 230 219 / 0.3)"
                      strokeDasharray="4 4"
                      label={{ value: reference.label, position: "insideTopLeft", fill: "#736d62", fontSize: 10 }}
                    />
                  ))}
                  <Tooltip
                    cursor={{ stroke: "rgb(235 230 219 / 0.45)", strokeWidth: 1 }}
                    content={({ active, payload }) => {
                      const row = payload?.[0]?.payload as UserDay | undefined;
                      if (!active || !row) return null;
                      return (
                        <div className="panel panel-solid rounded-lg px-3 py-2 text-xs">
                          <p className="text-ink-400">{formatDay(row.date)}</p>
                          <p className="mt-1 flex items-center gap-2">
                            <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: LINE_COLOR }} aria-hidden />
                            <span className="tabular text-sm font-semibold text-ink-50">{formatScore(row.risk_score)}</span>
                            <span className="text-ink-400">{row.risk_level}</span>
                          </p>
                          {row.is_anomaly && <p className="mt-0.5 text-signal-300">Anomaly day</p>}
                          <p className="mt-0.5 text-ink-500">Cluster {row.cluster_id} · click for evidence</p>
                        </div>
                      );
                    }}
                  />
                  <Line
                    type="linear"
                    dataKey="risk_score"
                    name="Risk score"
                    stroke={LINE_COLOR}
                    strokeWidth={1.5}
                    dot={false}
                    activeDot={{ r: 4, strokeWidth: 2, stroke: "#0c0b0a" }}
                    isAnimationActive={false}
                  />
                  <Scatter
                    dataKey="anomaly_point"
                    name="Anomaly day"
                    fill={ANOMALY_COLOR}
                    stroke="#0c0b0a"
                    strokeWidth={1.5}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-400">
              <span className="inline-flex items-center gap-2">
                <span className="h-0.5 w-4 rounded-full" style={{ backgroundColor: LINE_COLOR }} aria-hidden />
                Daily risk score
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="size-2.5 rounded-full ring-2 ring-surface" style={{ backgroundColor: ANOMALY_COLOR }} aria-hidden />
                Anomaly day ({anomalyCount})
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
