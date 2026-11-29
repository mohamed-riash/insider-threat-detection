import { COMPONENT_COLORS, COMPONENT_LABELS } from "@/components/charts/chart-theme";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { formatCompact, formatDay, formatScore } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { UserProfile } from "@/types/api";

export function HistoricalVsRecentCard({ profile }: { profile: UserProfile }) {
  const { historical_vs_recent: data } = profile;
  const delta =
    data.recent_score === null || data.historical_score === null ? null : data.recent_score - data.historical_score;
  const rows = [
    {
      label: "Earlier",
      caption: `Before ${formatDay(data.recent_window_start)}`,
      score: data.historical_score,
      daily: data.historical_average_daily,
    },
    {
      label: "Recent",
      caption: `${formatDay(data.recent_window_start)} – ${formatDay(data.recent_window_end)}`,
      score: data.recent_score,
      daily: data.recent_average_daily,
    },
  ];

  return (
    <Card>
      <CardHeader
        title="Earlier vs recent risk"
        description="Peak daily score before and inside the last 30 days. The user score is the higher of the two."
      />
      <CardContent className="space-y-5">
        {rows.map((row) => (
          <div key={row.label}>
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-ink-200">{row.label}</p>
                <p className="text-xs text-ink-500">{row.caption}</p>
              </div>
              <p className="tabular text-2xl font-semibold text-ink-50">{formatScore(row.score)}</p>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-700/40">
              <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(row.score ?? 0, 100)}%` }} />
            </div>
            <p className="tabular mt-1.5 text-xs text-ink-500">
              Average daily score {row.daily === null ? "—" : formatScore(row.daily)}
            </p>
          </div>
        ))}
        <p className="border-t border-ink-500/10 pt-4 text-xs text-ink-400">
          {delta === null ? (
            data.recent_score === null
              ? "No activity in the recent window."
              : "No activity before the recent window."
          ) : (
            <>
              Recent is{" "}
              <span className={cn("tabular font-semibold", delta > 0 ? "text-elevated" : "text-risk-low")}>
                {delta > 0 ? "+" : ""}
                {delta.toFixed(1)}
              </span>{" "}
              points {delta > 0 ? "above" : "below"} the earlier peak.
            </>
          )}
        </p>
      </CardContent>
    </Card>
  );
}

export function ComponentContributionCard({ profile }: { profile: UserProfile }) {
  const total = profile.components.reduce((sum, item) => sum + item.weighted_contribution, 0);

  return (
    <Card>
      <CardHeader
        title="Risk component contribution"
        description="Average weighted contribution of each component to this user's daily score"
      />
      <CardContent>
        <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Contribution split">
          {profile.components.map((item) => (
            <div
              key={item.component}
              className="first:rounded-l-full last:rounded-r-full"
              style={{ flexGrow: Math.max(item.weighted_contribution, 0.01), backgroundColor: COMPONENT_COLORS[item.component] }}
              title={`${COMPONENT_LABELS[item.component]}: ${item.weighted_contribution.toFixed(1)}`}
            />
          ))}
        </div>
        <table className="mt-5 w-full text-sm">
          <thead>
            <tr className="text-xs text-ink-500">
              <th scope="col" className="pb-2 text-left font-medium">Component</th>
              <th scope="col" className="pb-2 text-right font-medium">Weight</th>
              <th scope="col" className="pb-2 text-right font-medium">Avg score</th>
              <th scope="col" className="pb-2 text-right font-medium">Contribution</th>
            </tr>
          </thead>
          <tbody className="tabular divide-y divide-ink-500/10">
            {profile.components.map((item) => (
              <tr key={item.component}>
                <td className="py-2 text-ink-200">
                  <span className="inline-flex items-center gap-2">
                    <span className="size-2.5 rounded-sm" style={{ backgroundColor: COMPONENT_COLORS[item.component] }} aria-hidden />
                    {COMPONENT_LABELS[item.component]}
                  </span>
                </td>
                <td className="py-2 text-right text-ink-400">{Math.round(item.weight * 100)}%</td>
                <td className="py-2 text-right text-ink-300">{formatScore(item.average_score)}</td>
                <td className="py-2 text-right font-semibold text-ink-100">{item.weighted_contribution.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-ink-500/20 text-ink-300">
              <td className="pt-2 text-xs" colSpan={3}>
                Average daily score
              </td>
              <td className="tabular pt-2 text-right font-semibold text-ink-50">{total.toFixed(1)}</td>
            </tr>
          </tfoot>
        </table>
      </CardContent>
    </Card>
  );
}

const GROUP_LABELS: Record<string, string> = { login: "Logon", usb: "USB", file: "Files", email: "Email" };

export function BehaviorComparisonCard({ profile }: { profile: UserProfile }) {
  const groups = Object.keys(GROUP_LABELS).map((group) => ({
    group,
    rows: profile.behavior.filter((item) => item.group === group),
  }));

  return (
    <Card>
      <CardHeader
        title="Activity behaviour comparison"
        description="This user's daily average against the average over all user-days"
      />
      <CardContent className="grid gap-x-8 gap-y-5 md:grid-cols-2">
        {groups.map(({ group, rows }) => (
          <div key={group}>
            <p className="mb-2 text-xs font-medium tracking-wide text-ink-500 uppercase">{GROUP_LABELS[group]}</p>
            <ul className="space-y-2">
              {rows.map((row) => {
                const ratio = row.population_mean > 0 ? row.user_mean / row.population_mean : null;
                const width = ratio === null ? 0 : Math.min(ratio / 3, 1) * 100;
                const elevated = ratio !== null && ratio >= 2;
                return (
                  <li key={row.feature} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
                    <span className="truncate text-ink-300" title={row.label}>
                      {row.label}
                    </span>
                    <span className="tabular text-xs text-ink-400">
                      <span className="text-ink-100">{formatCompact(row.user_mean)}</span> vs {formatCompact(row.population_mean)}
                      <span
                        className={cn(
                          "ml-2 inline-block w-12 rounded px-1 text-right",
                          elevated ? "bg-elevated/15 text-elevated" : "text-ink-500",
                        )}
                      >
                        {ratio === null ? "—" : `${ratio.toFixed(1)}×`}
                      </span>
                    </span>
                    <div className="relative col-span-2 h-1 rounded-full bg-ink-700/40">
                      <div
                        className={cn("h-full rounded-full", elevated ? "bg-elevated" : "bg-ink-400/70")}
                        style={{ width: `${width}%` }}
                      />
                      <span className="absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-ink-300/60" style={{ left: "33.3%" }} aria-hidden />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <p className="text-xs text-ink-500 md:col-span-2">
          The tick marks the population average (1×). Bars are capped at 3×; values of 2× or more are highlighted.
        </p>
      </CardContent>
    </Card>
  );
}
