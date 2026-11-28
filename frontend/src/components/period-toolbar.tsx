import type { ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { useHealth } from "@/api/queries";
import { DateRangeFilter } from "@/components/date-range-filter";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDateRange } from "@/hooks/use-date-range";
import { daysBetween, formatDay, formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Period } from "@/types/api";

interface PeriodToolbarProps {
  period?: Period;
  fetching?: boolean;
  onRefresh?: () => void;
  actions?: ReactNode;
  note?: ReactNode;
}

/** The single filter row above a page: date range first, then page actions. */
export function PeriodToolbar({ period, fetching, onRefresh, actions, note }: PeriodToolbarProps) {
  const { range, setRange } = useDateRange();
  const health = useHealth();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {health.data ? (
          <DateRangeFilter
            value={range}
            onChange={setRange}
            minDate={health.data.dataset_start_date}
            maxDate={health.data.dataset_end_date}
          />
        ) : (
          <Skeleton className="h-8 w-80" />
        )}
        <div className="flex flex-wrap items-center gap-3">
          {period && (
            <p className="tabular text-xs text-slate-400">
              {formatDay(period.start_date)} – {formatDay(period.end_date)}
              <span className="text-slate-500"> · {formatInteger(daysBetween(period.start_date, period.end_date))} days</span>
            </p>
          )}
          {actions}
          {onRefresh && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onRefresh();
                void health.refetch();
              }}
              disabled={fetching}
            >
              <RefreshCw className={cn(fetching && "animate-spin")} aria-hidden />
              Refresh
            </Button>
          )}
        </div>
      </div>
      {note && <p className="text-xs text-slate-500">{note}</p>}
    </div>
  );
}
