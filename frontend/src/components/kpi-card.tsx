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
  default: "text-cyan-300 bg-accent/10 border-accent/20",
  anomaly: "text-violet-300 bg-violet-500/10 border-violet-400/20",
  high: "text-orange-300 bg-risk-high/10 border-risk-high/25",
  critical: "text-red-300 bg-risk-critical/10 border-risk-critical/25",
  low: "text-emerald-300 bg-risk-low/10 border-risk-low/25",
};

export function KpiCard({ label, value, icon: Icon, hint, to, tone = "default" }: KpiCardProps) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className={cn("grid size-9 place-items-center rounded-lg border", toneStyles[tone])}>
          <Icon className="size-4.5" aria-hidden />
        </span>
        {to && (
          <ArrowUpRight className="size-4 text-slate-600 transition-colors group-hover:text-slate-300" aria-hidden />
        )}
      </div>
      <div>
        <p className="text-xs font-medium tracking-wide text-slate-400 uppercase">{label}</p>
        <p className="tabular mt-1.5 text-[28px] leading-none font-semibold text-slate-50">{value}</p>
        {hint && <p className="mt-2 text-xs text-slate-500">{hint}</p>}
      </div>
    </>
  );

  if (!to) return <div className="glass flex flex-col gap-4 p-5">{body}</div>;

  return (
    <Link
      to={to}
      className="glass group flex flex-col gap-4 p-5 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-slate-400/25"
    >
      {body}
    </Link>
  );
}

export function KpiCardSkeleton() {
  return (
    <div className="glass flex flex-col gap-4 p-5">
      <Skeleton className="size-9 rounded-lg" />
      <div className="space-y-2.5">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-7 w-20" />
        <Skeleton className="h-3 w-32" />
      </div>
    </div>
  );
}

export function KpiGrid({ children, label, columns = 5 }: { children: ReactNode; label: string; columns?: 4 | 5 | 6 }) {
  const layout = {
    4: "sm:grid-cols-2 xl:grid-cols-4",
    5: "sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5",
    6: "sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6",
  }[columns];
  return (
    <section aria-label={label} className={cn("grid grid-cols-1 gap-4", layout)}>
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
