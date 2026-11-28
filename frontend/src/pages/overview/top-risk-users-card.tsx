import { Link, useLocation } from "react-router";
import { History } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { RiskBadge } from "@/components/risk-badge";
import { withSharedParams } from "@/components/layout/navigation";
import { formatDay, formatInteger, formatScore } from "@/lib/format";
import { riskStyles } from "@/lib/risk";
import type { UserRiskSummary } from "@/types/api";

interface TopRiskUsersCardProps {
  users: UserRiskSummary[];
}

export function TopRiskUsersCard({ users }: TopRiskUsersCardProps) {
  const { search } = useLocation();

  return (
    <Card>
      <CardHeader
        title="Top risk users"
        description="Ranked by the Risk Engine's user score (latest assessment, not filtered by date)"
        action={
          <Link
            to={withSharedParams("/risk", search)}
            className="text-xs font-medium text-cyan-300 hover:text-cyan-200"
          >
            View all
          </Link>
        }
      />
      <CardContent className="px-0 pb-2">
        <div className="overflow-x-auto">
          <table className="w-full min-w-180 text-sm">
            <thead>
              <tr className="border-b border-slate-500/10 text-xs text-slate-400">
                <th scope="col" className="py-2.5 pr-2 pl-5 text-left font-medium">#</th>
                <th scope="col" className="px-3 py-2.5 text-left font-medium">User ID</th>
                <th scope="col" className="px-3 py-2.5 text-left font-medium">Risk score</th>
                <th scope="col" className="px-3 py-2.5 text-left font-medium">Level</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Anomaly days</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Critical days</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Cluster</th>
                <th scope="col" className="py-2.5 pr-5 pl-3 text-right font-medium whitespace-nowrap">Last assessment</th>
              </tr>
            </thead>
            <tbody className="tabular divide-y divide-slate-500/10">
              {users.map((user, index) => (
                <tr key={user.user_id} className="transition-colors hover:bg-slate-700/20">
                  <td className="py-2.5 pr-2 pl-5 text-slate-500">{index + 1}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <Link
                      to={withSharedParams(`/users/${user.user_id}`, search)}
                      className="font-mono text-slate-100 hover:text-cyan-300"
                    >
                      {user.user_id}
                    </Link>
                    {user.score_source === "historical" && (
                      <span
                        title="No activity in the last 30 days, so this is the historical score"
                        className="ml-2 inline-flex translate-y-0.5 text-slate-500"
                      >
                        <History className="size-3.5" aria-label="Historical score" />
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="w-9 font-semibold text-slate-100">{formatScore(user.risk_score)}</span>
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-700/40">
                        <div
                          className={`h-full rounded-full ${riskStyles[user.risk_level].bar}`}
                          style={{ width: `${Math.min(user.risk_score, 100)}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <RiskBadge level={user.risk_level} />
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{formatInteger(user.anomaly_days)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{formatInteger(user.critical_risk_days)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{user.cluster_id}</td>
                  <td className="py-2.5 pr-5 pl-3 text-right whitespace-nowrap text-slate-400">{formatDay(user.last_assessment)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
