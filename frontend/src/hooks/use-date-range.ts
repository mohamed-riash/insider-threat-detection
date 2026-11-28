import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import type { DateRange } from "@/types/api";

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function readDay(value: string | null) {
  return value && ISO_DAY.test(value) ? value : undefined;
}

export function useDateRange() {
  const [searchParams, setSearchParams] = useSearchParams();
  const start = readDay(searchParams.get("start_date"));
  const end = readDay(searchParams.get("end_date"));

  const range = useMemo<DateRange>(() => {
    const value: DateRange = {};
    if (start) value.start_date = start;
    if (end) value.end_date = end;
    return value;
  }, [start, end]);

  const setRange = useCallback(
    (next: DateRange) => {
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current);
          for (const key of ["start_date", "end_date"] as const) {
            const value = next[key];
            if (value) params.set(key, value);
            else params.delete(key);
          }
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  return { range, setRange };
}
