import type { ReactNode } from "react";
import { ErrorState } from "@/components/state-views";
import { Skeleton } from "@/components/ui/skeleton";
import { KpiGridSkeleton } from "@/components/kpi-card";
import { describeApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";

export function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex max-w-375 flex-col gap-6">{children}</div>;
}

interface QueryContentProps<T> {
  data: T | undefined;
  error: unknown;
  isError: boolean;
  isFetching: boolean;
  isPlaceholderData?: boolean;
  refetch: () => unknown;
  skeleton?: ReactNode;
  children: (data: T) => ReactNode;
}

/**
 * Standard loading / error / stale handling for a page-level query.
 * While new filters load, the previous render stays on screen, dimmed.
 */
export function QueryContent<T>({
  data,
  error,
  isError,
  isFetching,
  isPlaceholderData,
  refetch,
  skeleton,
  children,
}: QueryContentProps<T>) {
  if (isError && !data) {
    return <ErrorState message={describeApiError(error)} onRetry={() => void refetch()} retrying={isFetching} />;
  }
  if (!data) return <>{skeleton ?? <PageSkeleton />}</>;

  return (
    <div
      className={cn("flex flex-col gap-6 transition-opacity", isPlaceholderData && "pointer-events-none opacity-60")}
      aria-busy={isFetching}
    >
      {isError && (
        <p role="alert" className="rounded-lg border border-risk-critical/30 bg-risk-critical/10 px-4 py-2.5 text-sm text-elevated">
          Couldn't refresh: {describeApiError(error)} Showing the last loaded data.
        </p>
      )}
      {children(data)}
    </div>
  );
}

export function PageSkeleton({ kpis = 5 }: { kpis?: 4 | 5 | 6 }) {
  return (
    <div className="flex flex-col gap-6" aria-busy aria-label="Loading">
      <KpiGridSkeleton count={kpis} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="panel h-95 p-5 xl:col-span-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="mt-6 h-72.5 w-full" />
        </div>
        <div className="panel h-95 space-y-5 p-5">
          <Skeleton className="h-4 w-32" />
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-8 w-full" />
          ))}
        </div>
      </div>
      <div className="panel h-90 p-5">
        <Skeleton className="h-4 w-40" />
        {Array.from({ length: 7 }, (_, index) => (
          <Skeleton key={index} className="mt-4 h-6 w-full" />
        ))}
      </div>
    </div>
  );
}
