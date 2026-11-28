import { EmptyState } from "@/components/state-views";
import { formatInteger, formatPercent } from "@/lib/format";
import { riskStyles } from "@/lib/risk";
import type { RiskLevel } from "@/types/api";

interface LevelBreakdownProps {
  items: { risk_level: RiskLevel; count: number; percentage: number }[];
  unit: string;
}

export function LevelBreakdown({ items, unit }: LevelBreakdownProps) {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  if (total === 0) return <EmptyState title={`No ${unit} in this period`} />;
  const visible = items.filter((item) => item.count > 0);

  return (
    <>
      <div
        className="flex h-3 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={items.map((item) => `${item.risk_level} ${formatPercent(item.percentage)}`).join(", ")}
      >
        {visible.map((item) => (
          <div
            key={item.risk_level}
            title={`${item.risk_level}: ${formatInteger(item.count)} ${unit} (${formatPercent(item.percentage)})`}
            className={`${riskStyles[item.risk_level].bar} min-w-1 first:rounded-l-full last:rounded-r-full`}
            style={{ flexGrow: item.count }}
          />
        ))}
      </div>

      <ul className="mt-5 space-y-3.5">
        {items.map((item) => {
          const { icon: Icon, bar, color } = riskStyles[item.risk_level];
          return (
            <li key={item.risk_level} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5">
              <span className="flex items-center gap-2 text-sm text-slate-200">
                <Icon className="size-4" style={{ color }} aria-hidden />
                {item.risk_level}
              </span>
              <span className="tabular text-sm text-slate-300">
                <span className="font-semibold text-slate-100">{formatInteger(item.count)}</span>
                <span className="ml-2 inline-block w-14 text-right text-slate-500">{formatPercent(item.percentage)}</span>
              </span>
              <div className="col-span-2 h-1 overflow-hidden rounded-full bg-slate-700/40">
                <div
                  className={`h-full rounded-full ${bar}`}
                  style={{ width: `${Math.max(item.percentage, item.count > 0 ? 0.6 : 0)}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function ThresholdNote({ subject = "daily score" }: { subject?: string }) {
  return (
    <p className="mt-6 border-t border-slate-500/10 pt-4 text-xs leading-relaxed text-slate-500">
      Levels follow the Risk Engine thresholds on the 0–100 {subject}: Low &lt; 25, Moderate 25–50, High 50–75,
      Critical ≥ 75.
    </p>
  );
}
