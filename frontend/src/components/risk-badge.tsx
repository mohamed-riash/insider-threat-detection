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
        "inline-flex items-center gap-1 rounded-xs border px-1.5 py-px font-mono text-[10.5px] tracking-wider whitespace-nowrap uppercase",
        badge,
        className,
      )}
    >
      <Icon className="size-3" aria-hidden />
      {level}
    </span>
  );
}
