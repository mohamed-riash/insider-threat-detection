import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { axisTick, cursorFill, gridStroke } from "@/components/charts/chart-theme";
import { EmptyState } from "@/components/state-views";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatInteger, formatPercent } from "@/lib/format";
import type { Rule, RuleStrength } from "@/types/api";

// Strength is ordinal, so it gets one hue from light to dark rather than separate colours.
const STRENGTH_COLORS: Record<RuleStrength, string> = {
  Strong: "#67e8f9",
  Moderate: "#0891b2",
  Weak: "#475569",
};
const STRENGTH_ORDER: RuleStrength[] = ["Weak", "Moderate", "Strong"];

interface RuleChartProps {
  rules: Rule[] | undefined;
  loading: boolean;
  onOpen: (ruleId: string) => void;
}

function RuleTooltip({ rule }: { rule: Rule }) {
  return (
    <div className="glass glass-strong max-w-xs rounded-lg px-3 py-2 text-xs">
      <p className="font-mono text-slate-400">{rule.rule_id}</p>
      <p className="mt-1 font-mono text-slate-100">
        {rule.antecedent} → {rule.consequent}
      </p>
      <p className="tabular mt-1 text-slate-300">
        Support {formatPercent(rule.support * 100, 2)} · Confidence {formatPercent(rule.confidence * 100)} · Lift{" "}
        <span className="font-semibold text-slate-50">{rule.lift.toFixed(2)}</span>
      </p>
      <p className="text-slate-500">
        {rule.strength} · {rule.theme}
      </p>
    </div>
  );
}

export function SupportConfidenceCard({ rules, loading, onOpen }: RuleChartProps) {
  return (
    <Card>
      <CardHeader
        title="Support vs confidence"
        description="Each dot is a rule; larger dots have higher lift. Support uses a log scale."
      />
      <CardContent>
        {loading || !rules ? (
          <Skeleton className="h-80 w-full" />
        ) : rules.length === 0 ? (
          <EmptyState title="No rules match these filters" />
        ) : (
          <>
            <div className="h-80" role="img" aria-label={`Scatter of ${rules.length} rules by support and confidence`}>
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 12, bottom: 8, left: 0 }}>
                  <CartesianGrid stroke={gridStroke} />
                  <XAxis
                    type="number"
                    dataKey="support"
                    scale="log"
                    domain={["auto", "auto"]}
                    tick={axisTick}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value: number) => formatPercent(value * 100, value < 0.01 ? 1 : 0)}
                    name="Support"
                  />
                  <YAxis
                    type="number"
                    dataKey="confidence"
                    domain={[0, 1]}
                    tick={axisTick}
                    tickLine={false}
                    axisLine={false}
                    width={44}
                    tickFormatter={(value: number) => `${Math.round(value * 100)}%`}
                    name="Confidence"
                  />
                  <ZAxis type="number" dataKey="lift" range={[24, 220]} name="Lift" />
                  <Tooltip
                    cursor={{ strokeDasharray: "4 4", stroke: "rgb(148 163 184 / 0.4)" }}
                    content={({ active, payload }) => {
                      const rule = payload?.[0]?.payload as Rule | undefined;
                      return active && rule ? <RuleTooltip rule={rule} /> : null;
                    }}
                  />
                  {STRENGTH_ORDER.map((strength) => (
                    <Scatter
                      key={strength}
                      name={strength}
                      data={rules.filter((rule) => rule.strength === strength)}
                      fill={STRENGTH_COLORS[strength]}
                      fillOpacity={0.8}
                      stroke="#111827"
                      strokeWidth={1}
                      isAnimationActive={false}
                      onClick={(point) => onOpen((point as unknown as { payload: Rule }).payload.rule_id)}
                      className="cursor-pointer"
                    />
                  ))}
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
              {[...STRENGTH_ORDER].reverse().map((strength) => (
                <span key={strength} className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: STRENGTH_COLORS[strength] }} aria-hidden />
                  {strength} ({strength === "Strong" ? "lift ≥ 5" : strength === "Moderate" ? "lift 2–5" : "lift < 2"}) ·{" "}
                  {formatInteger(rules.filter((rule) => rule.strength === strength).length)}
                </span>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

const MAX_BARS = 12;

export function LiftComparisonCard({ rules, loading, onOpen }: RuleChartProps) {
  const top = (rules ?? []).slice(0, MAX_BARS).map((rule) => ({
    ...rule,
    label: `${rule.rule_id}`,
  }));

  return (
    <Card>
      <CardHeader title="Lift comparison" description={`The ${MAX_BARS} highest-lift rules that match the filters`} />
      <CardContent>
        {loading || !rules ? (
          <Skeleton className="h-80 w-full" />
        ) : top.length === 0 ? (
          <EmptyState title="No rules match these filters" />
        ) : (
          <div className="h-85" role="img" aria-label={`Lift of the top ${top.length} rules`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }} barCategoryGap={4}>
                <CartesianGrid horizontal={false} stroke={gridStroke} />
                <XAxis type="number" tick={axisTick} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="label" tick={{ ...axisTick, fontFamily: "ui-monospace, monospace" }} tickLine={false} axisLine={false} width={64} />
                <Tooltip
                  cursor={{ fill: cursorFill }}
                  content={({ active, payload }) => {
                    const rule = payload?.[0]?.payload as Rule | undefined;
                    return active && rule ? <RuleTooltip rule={rule} /> : null;
                  }}
                />
                <Bar
                  dataKey="lift"
                  radius={[0, 4, 4, 0]}
                  isAnimationActive={false}
                  className="cursor-pointer"
                  onClick={(entry) => onOpen((entry as unknown as Rule).rule_id)}
                  label={{ position: "right", fill: "#cbd5e1", fontSize: 11, formatter: (value: unknown) => Number(value).toFixed(1) }}
                >
                  {top.map((rule) => (
                    <Cell key={rule.rule_id} fill={STRENGTH_COLORS[rule.strength]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
