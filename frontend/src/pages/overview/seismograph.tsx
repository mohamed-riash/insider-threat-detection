import { useMemo, useRef, useState, type PointerEvent } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDateRange } from "@/hooks/use-date-range";
import { formatDay, formatInteger, formatMonth } from "@/lib/format";
import type { TimelinePoint } from "@/types/api";

const BAR = 3;
const HEIGHT = 240;
const MID = HEIGHT * 0.62;
const MIN_DRAG_DAYS = 2;

interface SeismographProps {
  timeline: TimelinePoint[];
}

/**
 * Every day of the dataset as one trace. Above the line: High and Critical user-days.
 * Below: anomaly days. Dragging across it sets the page's date range.
 */
export function Seismograph({ timeline }: SeismographProps) {
  const { range, setRange } = useDateRange();
  const frameRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);

  const width = timeline.length * BAR;
  const { upMax, downMax, months } = useMemo(() => {
    let up = 1;
    let down = 1;
    const ticks: { index: number; label: string }[] = [];
    timeline.forEach((point, index) => {
      up = Math.max(up, point.high_risk_days + point.critical_risk_days);
      down = Math.max(down, point.anomaly_days);
      if (index === 0 || point.date.slice(0, 7) !== timeline[index - 1]!.date.slice(0, 7)) {
        ticks.push({ index, label: formatMonth(point.date) });
      }
    });
    return { upMax: up, downMax: down, months: ticks };
  }, [timeline]);

  // One path per colour instead of ~1,500 rects: far fewer DOM nodes, and hovering doesn't touch them.
  const bars = useMemo(() => {
    let high = "";
    let critical = "";
    let anomaly = "";
    const bar = (x: number, y: number, h: number) => (h > 0 ? `M${x} ${y}h${BAR - 1}v${h}h${1 - BAR}z` : "");
    timeline.forEach((point, index) => {
      const x = index * BAR;
      const highHeight = (point.high_risk_days / upMax) * (MID - 6);
      const criticalHeight = (point.critical_risk_days / upMax) * (MID - 6);
      high += bar(x, MID - highHeight, highHeight);
      critical += bar(x, MID - highHeight - criticalHeight, criticalHeight);
      anomaly += bar(x, MID + 1, (point.anomaly_days / downMax) * (HEIGHT - MID - 6));
    });
    return { high, critical, anomaly };
  }, [timeline, upMax, downMax]);

  const indexOf = (date: string | undefined, fallback: number) => {
    if (!date) return fallback;
    const found = timeline.findIndex((point) => point.date >= date);
    return found === -1 ? timeline.length - 1 : found;
  };
  const selection = drag
    ? { from: Math.min(drag.from, drag.to), to: Math.max(drag.from, drag.to) }
    : range.start_date || range.end_date
      ? {
          from: indexOf(range.start_date, 0),
          to: range.end_date ? Math.max(0, timeline.findLastIndex((point) => point.date <= range.end_date!)) : timeline.length - 1,
        }
      : null;

  function dayAt(event: PointerEvent<HTMLDivElement>) {
    const rect = frameRef.current!.getBoundingClientRect();
    const ratio = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 0.9999);
    return Math.floor(ratio * timeline.length);
  }

  function finishDrag() {
    if (!drag) return;
    const from = Math.min(drag.from, drag.to);
    const to = Math.max(drag.from, drag.to);
    setDrag(null);
    if (to - from + 1 < MIN_DRAG_DAYS) return;
    setRange({
      start_date: from === 0 ? undefined : timeline[from]!.date,
      end_date: to === timeline.length - 1 ? undefined : timeline[to]!.date,
    });
  }

  const hovered = hover === null ? null : timeline[hover];

  return (
    <section aria-labelledby="seismograph-title" className="panel overflow-hidden">
      <header className="flex flex-wrap items-end justify-between gap-4 px-5 pt-5">
        <div>
          <p className="kicker text-ink-500">Fig. 1 — 501 days</p>
          <h2 id="seismograph-title" className="mt-1 font-display text-[28px] leading-none text-ink-50">
            Seismograph
          </h2>
          <p className="mt-2 max-w-xl text-xs leading-relaxed text-ink-400">
            Each sliver is one day. Above the line, user-days that reached High or Critical; below it, the days
            Isolation Forest flagged. Drag across the trace to focus the whole page on that stretch.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-400">
          <Legend color="var(--color-risk-critical)" label="Critical" />
          <Legend color="var(--color-risk-high)" label="High" />
          <Legend color="var(--color-accent)" label="Anomaly" />
          {selection && !drag && (
            <Button variant="outline" size="sm" onClick={() => setRange({})}>
              <X aria-hidden />
              Clear focus
            </Button>
          )}
        </div>
      </header>

      <div className="relative mt-5 px-5 pb-4">
        <div
          ref={frameRef}
          className="relative cursor-crosshair touch-none select-none"
          style={{ height: HEIGHT }}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            const day = dayAt(event);
            setDrag({ from: day, to: day });
          }}
          onPointerMove={(event) => {
            const day = dayAt(event);
            setHover(day);
            if (drag) setDrag({ ...drag, to: day });
          }}
          onPointerUp={finishDrag}
          onPointerCancel={() => setDrag(null)}
          onPointerLeave={() => {
            if (!drag) setHover(null);
          }}
          role="img"
          aria-label={`Daily trace of ${timeline.length} days: High and Critical user-days above the line, anomaly days below. Peak of ${formatInteger(upMax)} flagged user-days in one day.`}
        >
          <svg viewBox={`0 0 ${width} ${HEIGHT}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
            {[0.25, 0.5, 0.75, 1].map((step) => (
              <line key={step} x1={0} x2={width} y1={MID - (MID - 6) * step} y2={MID - (MID - 6) * step} stroke="rgb(235 230 219 / 0.05)" />
            ))}
            <path d={bars.high} fill="var(--color-risk-high)" />
            <path d={bars.critical} fill="var(--color-risk-critical)" />
            <path d={bars.anomaly} fill="var(--color-accent)" opacity={0.85} />
            <line x1={0} x2={width} y1={MID} y2={MID} stroke="rgb(235 230 219 / 0.35)" />
            {selection && (
              <>
                <rect x={0} y={0} width={selection.from * BAR} height={HEIGHT} fill="#0c0b0a" opacity={0.72} />
                <rect x={(selection.to + 1) * BAR} y={0} width={width - (selection.to + 1) * BAR} height={HEIGHT} fill="#0c0b0a" opacity={0.72} />
              </>
            )}
          </svg>

          {selection && (
            <>
              <span className="pointer-events-none absolute inset-y-0 w-px bg-accent" style={{ left: `${(selection.from / timeline.length) * 100}%` }} />
              <span className="pointer-events-none absolute inset-y-0 w-px bg-accent" style={{ left: `${((selection.to + 1) / timeline.length) * 100}%` }} />
            </>
          )}

          {hovered && hover !== null && (
            <>
              <span className="pointer-events-none absolute inset-y-0 w-px bg-ink-100/50" style={{ left: `${((hover + 0.5) / timeline.length) * 100}%` }} />
              <div
                className="panel panel-solid pointer-events-none absolute top-2 z-10 w-48 px-3 py-2 text-xs"
                style={
                  hover / timeline.length > 0.6
                    ? { right: `${(1 - hover / timeline.length) * 100 + 1}%` }
                    : { left: `${((hover + 1) / timeline.length) * 100 + 1}%` }
                }
              >
                <p className="kicker text-ink-500">{formatDay(hovered.date)}</p>
                <Row color="var(--color-risk-critical)" value={hovered.critical_risk_days} label="critical" />
                <Row color="var(--color-risk-high)" value={hovered.high_risk_days} label="high" />
                <Row color="var(--color-accent)" value={hovered.anomaly_days} label="anomalies" />
                <p className="tabular mt-1 text-ink-500">{formatInteger(hovered.user_day_count)} people active</p>
              </div>
            </>
          )}
        </div>

        <div className="relative mt-2 h-4" aria-hidden>
          {months.map((month, index) =>
            index % 2 === 0 ? (
              <span
                key={month.index}
                className="kicker absolute -translate-x-1/2 text-[9.5px] whitespace-nowrap text-ink-600"
                style={{ left: `${(month.index / timeline.length) * 100}%` }}
              >
                {month.label}
              </span>
            ) : null,
          )}
        </div>
      </div>
    </section>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-1 rounded-xs" style={{ backgroundColor: color }} aria-hidden />
      {label}
    </span>
  );
}

function Row({ color, value, label }: { color: string; value: number; label: string }) {
  return (
    <p className="mt-1 flex items-center gap-2">
      <span className="h-2.5 w-1 rounded-xs" style={{ backgroundColor: color }} aria-hidden />
      <span className="tabular w-8 text-sm text-ink-50">{formatInteger(value)}</span>
      <span className="text-ink-400">{label}</span>
    </p>
  );
}
