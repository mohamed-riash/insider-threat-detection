import { Activity, GitBranch } from "lucide-react";
import { useUserEvidence } from "@/api/queries";
import { COMPONENT_COLORS, COMPONENT_LABELS } from "@/components/charts/chart-theme";
import { RiskBadge } from "@/components/risk-badge";
import { ErrorState } from "@/components/state-views";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { describeApiError } from "@/lib/api-client";
import { formatCompact, formatDay, formatPercent, formatScore } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { UserEvidence } from "@/types/api";

interface EvidenceDialogProps {
  userId: string;
  date: string | null;
  onClose: () => void;
}

export function EvidenceDialog({ userId, date, onClose }: EvidenceDialogProps) {
  const evidence = useUserEvidence(userId, date);

  return (
    <Dialog
      open={date !== null}
      onClose={onClose}
      title={
        <span>
          Evidence · <span className="font-mono">{userId}</span>
        </span>
      }
      description={date ? formatDay(date) : undefined}
    >
      {evidence.isError ? (
        <ErrorState
          message={describeApiError(evidence.error)}
          onRetry={() => void evidence.refetch()}
          retrying={evidence.isFetching}
          className="border-none bg-transparent shadow-none"
        />
      ) : !evidence.data ? (
        <div className="space-y-4" aria-busy aria-label="Loading evidence">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : (
        <EvidenceBody data={evidence.data} />
      )}
    </Dialog>
  );
}

function EvidenceBody({ data }: { data: UserEvidence }) {
  const elevated = data.features.filter((item) => item.observed > 0 || item.user_baseline > 0);

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div>
          <p className="text-xs text-slate-500">Daily risk score</p>
          <p className="tabular text-3xl font-semibold text-slate-50">{formatScore(data.risk_score)}</p>
        </div>
        <RiskBadge level={data.risk_level} className="text-sm" />
        {data.is_anomaly ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/10 px-2.5 py-0.5 text-xs text-violet-300">
            <Activity className="size-3.5" aria-hidden />
            Anomaly (score {data.anomaly_score.toFixed(3)})
          </span>
        ) : (
          <span className="text-xs text-slate-400">Not an anomaly (score {data.anomaly_score.toFixed(3)})</span>
        )}
        <span className="text-xs text-slate-400">Cluster {data.cluster_id}</span>
      </section>

      <section>
        <h3 className="mb-3 text-sm font-semibold text-slate-100">How the score was built</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          {data.components.map((item) => (
            <div key={item.component} className="rounded-xl border border-slate-500/15 bg-slate-900/40 p-3.5">
              <p className="flex items-center gap-2 text-xs text-slate-400">
                <span className="size-2.5 rounded-sm" style={{ backgroundColor: COMPONENT_COLORS[item.component] }} aria-hidden />
                {COMPONENT_LABELS[item.component]}
              </p>
              <p className="tabular mt-2 text-xl font-semibold text-slate-50">{formatScore(item.score)}</p>
              <p className="tabular mt-0.5 text-xs text-slate-500">
                × {Math.round(item.weight * 100)}% = <span className="text-slate-300">{item.weighted_contribution.toFixed(1)}</span>
              </p>
            </div>
          ))}
        </div>
        <p className="tabular mt-2 text-xs text-slate-500">
          Behavioural deviation combines personal deviation ({formatScore(data.deviation.personal)}) and global deviation (
          {formatScore(data.deviation.global)}).
        </p>
      </section>

      {data.top_deviations.length > 0 && (
        <section>
          <h3 className="mb-3 text-sm font-semibold text-slate-100">Largest deviations from normal behaviour</h3>
          <ul className="grid gap-2 sm:grid-cols-3">
            {data.top_deviations.map((item) => (
              <li key={item.feature} className="rounded-xl border border-risk-high/20 bg-risk-high/6 p-3.5">
                <p className="text-xs text-slate-400">{item.label}</p>
                <p className="tabular mt-1 text-lg font-semibold text-slate-50">{formatCompact(item.observed)}</p>
                <p className="tabular text-xs text-orange-300">deviation {item.deviation.toFixed(1)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h3 className="mb-1 text-sm font-semibold text-slate-100">Association pattern</h3>
        {data.association.rule ? (
          <div className="mt-2 rounded-xl border border-slate-500/15 bg-slate-900/40 p-4">
            <p className="flex items-center gap-2 font-mono text-sm text-slate-100">
              <GitBranch className="size-4 shrink-0 text-slate-500" aria-hidden />
              {data.association.rule.itemset}
            </p>
            <dl className="tabular mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs sm:grid-cols-4">
              <Metric label="Rule" value={data.association.rule.rule_id} />
              <Metric label="Lift" value={data.association.rule.lift.toFixed(1)} />
              <Metric label="Confidence" value={formatPercent(data.association.rule.confidence * 100)} />
              <Metric label="Patterns matched" value={String(data.association.pattern_count)} />
            </dl>
            {data.association.user_flag_rate !== null && (
              <p className="mt-3 text-xs text-slate-500">
                This user matches a pattern on {formatPercent(data.association.user_flag_rate * 100)} of their days
                {data.association.user_flag_rate > 0.5 ? ", so it looks like a habit rather than a one-off." : "."}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-400">No risk pattern matched on this day.</p>
        )}
      </section>

      <section>
        <h3 className="mb-3 text-sm font-semibold text-slate-100">Activity on this day</h3>
        <div className="overflow-x-auto rounded-xl border border-slate-500/10">
          <table className="w-full min-w-120 text-sm">
            <thead>
              <tr className="border-b border-slate-500/10 text-xs text-slate-400">
                <th scope="col" className="px-4 py-2 text-left font-medium">Feature</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Observed</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">User's usual day</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Difference</th>
              </tr>
            </thead>
            <tbody className="tabular divide-y divide-slate-500/10">
              {elevated.map((item) => {
                const ratio = item.user_baseline > 0 ? item.observed / item.user_baseline : null;
                const high = ratio !== null && ratio >= 2;
                return (
                  <tr key={item.feature}>
                    <td className="px-4 py-2 text-slate-300">{item.label}</td>
                    <td className={cn("px-4 py-2 text-right", high ? "font-semibold text-orange-300" : "text-slate-100")}>
                      {formatCompact(item.observed)}
                    </td>
                    <td className="px-4 py-2 text-right text-slate-400">{formatCompact(item.user_baseline)}</td>
                    <td className="px-4 py-2 text-right text-slate-400">
                      {ratio === null ? "—" : `${ratio.toFixed(1)}×`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Usual day is this user's average across all their observed days. Values of 2× or more are highlighted.
        </p>
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-slate-200">{value}</dd>
    </div>
  );
}
