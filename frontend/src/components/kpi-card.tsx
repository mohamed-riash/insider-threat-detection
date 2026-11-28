import type { ReactNode } from "react";
import { Link } from "react-router";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type KpiTone = "default" | "high" | "critical" | "anomaly" | "low";

interface KpiCardProps {
  label: string;
  value: string;
  icon: LucideIcon;
  hint?: ReactNode;
  to?: string;
  tone?: KpiTone;
}

const toneStyles: Record<KpiTone, string> = {
  default: "text-ink-400",
  anomaly: "text-signal-400",
  high: "text-risk-high",
  critical: "text-risk-critical",
  low: "text-risk-low",
};

/** A single figure in a ruled row: label, big numeral, footnote. */
export function KpiCard({ label, value, icon: Icon, hint, to, tone = "default" }: KpiCardProps) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="kicker flex items-center gap-2 text-ink-400">
          <Icon className={cn("size-3.5", toneStyles[tone])} aria-hidden />
          {label}
        </p>
        {to && (
          <ArrowUpRight
            className="size-3.5 text-ink-600 transition-[color,transform] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent"
            aria-hidden
          />
        )}
      </div>
      <p className="tabular mt-4 font-display text-[44px] leading-[0.9] text-ink-50">{value}</p>
      {hint && <p className="mt-3 text-xs leading-relaxed text-ink-500">{hint}</p>}
    </>
  );

  const className = "group relative flex min-w-0 flex-col px-5 py-5";
  if (!to) return <div className={className}>{body}</div>;

  return (
    <Link to={to} className={cn(className, "transition-colors hover:bg-ink-100/3")}>
      {body}
      <span
        className="absolute inset-x-5 bottom-0 h-px origin-left scale-x-0 bg-accent transition-transform duration-300 group-hover:scale-x-100"
        aria-hidden
      />
    </Link>
  );
}

export function KpiCardSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-5 py-5">
      <Skeleton className="h-3 w-28" />
      <Skeleton className="h-10 w-24" />
      <Skeleton className="h-3 w-36" />
    </div>
  );
}

const GRID_LAYOUT = {
  4: "sm:grid-cols-2 xl:grid-cols-4",
  5: "sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5",
  6: "sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6",
};

/** Figures share one ruled frame; the 1px gap shows the frame colour as hairlines. */
export function KpiGrid({ children, label, columns = 5 }: { children: ReactNode; label: string; columns?: 4 | 5 | 6 }) {
  return (
    <section
      aria-label={label}
      className={cn("grid grid-cols-1 gap-px overflow-hidden rounded-sm border border-ink-100/9 bg-ink-100/9 [&>*]:bg-surface", GRID_LAYOUT[columns])}
    >
      {children}
    </section>
  );
}

export function KpiGridSkeleton({ count = 5 }: { count?: 4 | 5 | 6 }) {
  return (
    <KpiGrid label="Loading indicators" columns={count}>
      {Array.from({ length: count }, (_, index) => (
        <KpiCardSkeleton key={index} />
      ))}
    </KpiGrid>
  );
}
