import { formatScore } from "@/lib/format";
import { riskStyles } from "@/lib/risk";
import type { RiskLevel } from "@/types/api";

export function ScoreBar({ value, level }: { value: number; level: RiskLevel }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="tabular w-9 font-semibold text-slate-100">{formatScore(value)}</span>
      <span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-700/40" aria-hidden>
        <span
          className={`block h-full rounded-full ${riskStyles[level].bar}`}
          style={{ width: `${Math.min(Math.max(value, 0), 100)}%` }}
        />
      </span>
    </span>
  );
}
