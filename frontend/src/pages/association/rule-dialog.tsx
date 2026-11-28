import { Link, useLocation } from "react-router";
import { ArrowRight } from "lucide-react";
import { useRuleDetail } from "@/api/queries";
import { withSharedParams } from "@/components/layout/navigation";
import { Pagination } from "@/components/pagination";
import { RiskBadge } from "@/components/risk-badge";
import { ErrorState } from "@/components/state-views";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useDateRange } from "@/hooks/use-date-range";
import { useUrlParams } from "@/hooks/use-url-params";
import { describeApiError } from "@/lib/api-client";
import { formatDay, formatInteger, formatPercent, formatScore } from "@/lib/format";
import type { Rule } from "@/types/api";
import { StrengthBadge, ThemeBadge } from "./rule-badges";

export function RuleDialog({ ruleId, onClose }: { ruleId: string | null; onClose: () => void }) {
  const { range } = useDateRange();
  const url = useUrlParams();
  const { search } = useLocation();
  const page = url.getPage("rule_page");
  const detail = useRuleDetail(ruleId, range, page);
  const data = detail.data?.rule.rule_id === ruleId ? detail.data : undefined;

  return (
    <Dialog open={ruleId !== null} onClose={onClose} title={<span className="font-mono">{ruleId}</span>} description="Rule details and matching user-days">
      {detail.isError ? (
        <ErrorState
          message={describeApiError(detail.error)}
          onRetry={() => void detail.refetch()}
          retrying={detail.isFetching}
          className="border-none bg-transparent shadow-none"
        />
      ) : !data ? (
        <div className="space-y-4" aria-busy aria-label="Loading rule">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <div className="space-y-6">
          <RuleSummary rule={data.rule} />
          <section>
            <h3 className="mb-1 text-sm font-semibold text-slate-100">Matching user-days</h3>
            {!data.evidence_available ? (
              <p className="text-sm text-slate-400">
                Only scoring patterns (rare, risk-only rules with lift ≥ 3) are matched against individual days. This rule
                is not one of them, so no day-level evidence is recorded for it.
              </p>
            ) : data.matching_days === 0 ? (
              <p className="text-sm text-slate-400">No day in the selected period had this as its strongest pattern.</p>
            ) : (
              <>
                <p className="tabular mb-3 text-xs text-slate-400">
                  Strongest match on {formatInteger(data.matching_days)} user-days across {formatInteger(data.matching_users)} users
                  {data.average_risk !== null && <> · average daily risk {formatScore(data.average_risk)}</>}
                </p>
                <div className="overflow-x-auto rounded-xl border border-slate-500/10">
                  <table className="w-full min-w-140 text-sm">
                    <thead>
                      <tr className="border-b border-slate-500/10 text-xs text-slate-400">
                        <th scope="col" className="px-4 py-2 text-left font-medium">User</th>
                        <th scope="col" className="px-4 py-2 text-left font-medium">Date</th>
                        <th scope="col" className="px-4 py-2 text-right font-medium">Risk</th>
                        <th scope="col" className="px-4 py-2 text-left font-medium">Level</th>
                        <th scope="col" className="px-4 py-2 text-right font-medium">Patterns</th>
                        <th scope="col" className="px-4 py-2 text-right font-medium">User flag rate</th>
                      </tr>
                    </thead>
                    <tbody className="tabular divide-y divide-slate-500/10">
                      {data.evidence.map((day) => (
                        <tr key={`${day.user_id}-${day.date}`}>
                          <td className="px-4 py-2">
                            <Link to={withSharedParams(`/users/${day.user_id}`, search)} className="font-mono text-slate-100 hover:text-cyan-300">
                              {day.user_id}
                            </Link>
                          </td>
                          <td className="px-4 py-2 text-slate-300">{formatDay(day.date)}</td>
                          <td className="px-4 py-2 text-right font-semibold text-slate-100">{formatScore(day.risk_score)}</td>
                          <td className="px-4 py-2">
                            <RiskBadge level={day.risk_level} />
                          </td>
                          <td className="px-4 py-2 text-right text-slate-300">{day.pattern_count}</td>
                          <td className="px-4 py-2 text-right text-slate-400">{formatPercent(day.user_flag_rate * 100)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  pagination={data.pagination}
                  onPageChange={(next) => url.update({ rule_page: next }, { resetPage: false })}
                  label="days"
                />
              </>
            )}
          </section>
        </div>
      )}
    </Dialog>
  );
}

function RuleSummary({ rule }: { rule: Rule }) {
  const flags = [
    rule.is_top && "Top rule",
    rule.is_distinct && "Distinct",
    rule.is_filtered && "Filtered",
    rule.is_scoring_pattern && "Scoring pattern",
    rule.is_risk_rule && "Risk items only",
    rule.is_near_structural && "Structural",
  ].filter(Boolean) as string[];

  return (
    <section className="space-y-4">
      <p className="flex flex-wrap items-center gap-2 font-mono text-base text-slate-50">
        {rule.antecedent}
        <ArrowRight className="size-4 text-accent" aria-label="implies" />
        {rule.consequent}
      </p>
      <div className="flex flex-wrap gap-1.5">
        <ThemeBadge theme={rule.theme} />
        <StrengthBadge strength={rule.strength} />
        {flags.map((flag) => (
          <span key={flag} className="rounded-full border border-slate-500/25 px-2 py-0.5 text-[11px] text-slate-400">
            {flag}
          </span>
        ))}
      </div>
      <dl className="tabular grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Support", formatPercent(rule.support * 100, 2)],
          ["Confidence", formatPercent(rule.confidence * 100)],
          ["Lift", rule.lift.toFixed(2)],
          ["Leverage", rule.leverage.toFixed(4)],
          ["Antecedent support", formatPercent(rule.antecedent_support * 100, 2)],
          ["Consequent support", formatPercent(rule.consequent_support * 100, 2)],
          ["Conviction", rule.conviction === null ? "∞" : rule.conviction.toFixed(2)],
          ["Items", String(rule.itemset_size)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-slate-500/15 bg-slate-900/40 px-3.5 py-2.5">
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="mt-0.5 font-semibold text-slate-100">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs leading-relaxed text-slate-500">
        On days with <span className="font-mono text-slate-400">{rule.antecedent}</span>, the day also has{" "}
        <span className="font-mono text-slate-400">{rule.consequent}</span> {formatPercent(rule.confidence * 100)} of the time,{" "}
        {rule.lift.toFixed(1)}× more often than if the two were unrelated.
      </p>
    </section>
  );
}
