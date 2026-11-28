import { riskStyles } from "@/lib/risk";
import { cn } from "@/lib/utils";
import type { RiskLevel } from "@/types/api";

interface RiskBadgeProps {
  level: RiskLevel;
  className?: string;
}

export function RiskBadge({ level, className }: RiskBadgeProps) {
  const { icon: Icon, badge } = riskStyles[level];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        badge,
        className,
      )}
    >
      <Icon className="size-3" aria-hidden />
      {level}
    </span>
  );
}
