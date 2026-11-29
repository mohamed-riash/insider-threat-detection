import { useState } from "react";
import { CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shiftDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DateRange } from "@/types/api";

interface DateRangeFilterProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
  minDate: string;
  maxDate: string;
}

const PRESETS = [
  { label: "All", days: null },
  { label: "30D", days: 30 },
  { label: "90D", days: 90 },
  { label: "6M", days: 182 },
] as const;

export function DateRangeFilter({ value, onChange, minDate, maxDate }: DateRangeFilterProps) {
  const applied = { start: value.start_date ?? minDate, end: value.end_date ?? maxDate };
  const [start, setStart] = useState(applied.start);
  const [end, setEnd] = useState(applied.end);
  // When the applied range changes from outside (URL, preset), show it: adjust state during render.
  const [shown, setShown] = useState(applied);
  if (applied.start !== shown.start || applied.end !== shown.end) {
    setShown(applied);
    setStart(applied.start);
    setEnd(applied.end);
  }

  const invalid = start > end;
  const dirty = start !== (value.start_date ?? minDate) || end !== (value.end_date ?? maxDate);

  function presetRange(days: number | null): DateRange {
    if (days === null) return {};
    const from = shiftDay(maxDate, -(days - 1));
    return { start_date: from < minDate ? minDate : from };
  }

  function isActive(days: number | null) {
    const preset = presetRange(days);
    return (
      (preset.start_date ?? minDate) === (value.start_date ?? minDate) &&
      (value.end_date ?? maxDate) === maxDate
    );
  }

  function apply() {
    if (invalid) return;
    onChange({
      start_date: start === minDate ? undefined : start,
      end_date: end === maxDate ? undefined : end,
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Quick ranges" className="flex rounded-lg border border-ink-500/20 bg-ink-900/40 p-0.5">
        {PRESETS.map(({ label, days }) => {
          const active = isActive(days);
          return (
            <button
              key={label}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(presetRange(days))}
              className={cn(
                "h-7 rounded-md px-2.5 text-xs font-medium transition-colors",
                active ? "bg-accent/15 text-signal-200" : "text-ink-400 hover:text-ink-100",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}
      >
        <div
          className={cn(
            "flex h-8 items-center gap-1.5 rounded-lg border bg-ink-900/40 px-2.5",
            invalid ? "border-risk-critical/60" : "border-ink-500/20",
          )}
        >
          <CalendarRange className="size-3.5 text-ink-500" aria-hidden />
          <label className="sr-only" htmlFor="range-start">
            Start date
          </label>
          <input
            id="range-start"
            type="date"
            value={start}
            min={minDate}
            max={maxDate}
            required
            onChange={(event) => setStart(event.target.value || minDate)}
            className="tabular bg-transparent text-xs text-ink-200 focus:outline-none"
          />
          <span className="text-xs text-ink-500" aria-hidden>
            →
          </span>
          <label className="sr-only" htmlFor="range-end">
            End date
          </label>
          <input
            id="range-end"
            type="date"
            value={end}
            min={minDate}
            max={maxDate}
            required
            onChange={(event) => setEnd(event.target.value || maxDate)}
            className="tabular bg-transparent text-xs text-ink-200 focus:outline-none"
          />
        </div>
        {dirty && (
          <Button type="submit" size="sm" disabled={invalid}>
            Apply
          </Button>
        )}
        {invalid && (
          <span role="alert" className="text-xs text-elevated">
            Start date must be before the end date.
          </span>
        )}
      </form>
    </div>
  );
}
