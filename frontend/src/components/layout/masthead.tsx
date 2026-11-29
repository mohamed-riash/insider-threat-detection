import { useEffect, useRef } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { Command, Search } from "lucide-react";
import { useHealth, useOverview } from "@/api/queries";
import { NAV_ITEMS, withSharedParams } from "@/components/layout/navigation";
import { formatDay, formatScore } from "@/lib/format";
import { riskStyles } from "@/lib/risk";
import { prefetchRoute } from "@/lib/route-loaders";
import { cn } from "@/lib/utils";

interface MastheadProps {
  onOpenCommand: () => void;
}

export function Masthead({ onOpenCommand }: MastheadProps) {
  const health = useHealth();
  const { search } = useLocation();
  const online = health.isSuccess;

  return (
    // Solid background, not backdrop-blur: the blur is recomputed every scroll frame and every ticker frame.
    <header className="sticky top-0 z-30 border-b border-ink-100/10 bg-canvas/97 print:hidden">
      <div className="mx-auto flex h-14 max-w-375 items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link to={withSharedParams("/dashboard", search)} className="group flex shrink-0 items-center gap-2.5" aria-label="Insider Threat Detection, home">
          <Mark />
          <span className="flex items-baseline gap-2">
            <span className="font-display text-[22px] leading-none text-ink-50">Insider Threat</span>
            <span className="kicker hidden text-accent sm:inline">Detection</span>
          </span>
        </Link>

        <p className="kicker hidden min-w-0 flex-1 truncate text-center text-ink-500 lg:block">
          CERT r4.2
          <Sep />
          1,000 subjects
          {health.data && (
            <>
              <Sep />
              {formatDay(health.data.dataset_start_date)} — {formatDay(health.data.dataset_end_date)}
            </>
          )}
        </p>

        <div className="ml-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenCommand}
            className="group flex h-8 items-center gap-2 rounded-sm border border-ink-100/12 pr-1.5 pl-2.5 text-xs text-ink-400 transition-colors hover:border-accent/60 hover:text-ink-100"
            aria-label="Search users and pages"
            aria-keyshortcuts="Control+K Meta+K"
          >
            <Search className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">Find a user or page</span>
            <kbd className="ml-1 hidden items-center gap-0.5 rounded-xs border border-ink-100/12 px-1 font-mono text-[10px] text-ink-500 sm:flex">
              <Command className="size-2.5" aria-hidden />K
            </kbd>
          </button>
          <span
            role="status"
            title={health.isPending ? "Connecting to the API" : online ? "API online" : "API unreachable"}
            className="kicker hidden items-center gap-2 text-ink-500 md:flex"
          >
            <span className="relative flex size-2">
              {online && <span className="absolute inset-0 animate-beacon rounded-full bg-accent" />}
              <span className={cn("relative size-2 rounded-full", health.isPending ? "bg-ink-600" : online ? "bg-accent" : "bg-risk-high")} />
            </span>
            {health.isPending ? "Linking" : online ? "Live" : "Offline"}
          </span>
        </div>
      </div>

      <IndexNav />
      <Wire />
    </header>
  );
}

function Sep() {
  return <span className="mx-2.5 text-ink-700">/</span>;
}

function Mark() {
  return (
    <svg viewBox="0 0 28 28" className="size-7 shrink-0" aria-hidden>
      <circle cx="14" cy="14" r="12.5" fill="none" stroke="var(--color-ink-600)" strokeWidth="1" />
      <circle cx="14" cy="14" r="7.5" fill="none" stroke="var(--color-ink-500)" strokeWidth="1" />
      <path d="M14 1.5v5M14 21.5v5M1.5 14h5M21.5 14h5" stroke="var(--color-ink-600)" strokeWidth="1" />
      <circle cx="18.5" cy="10" r="2.6" fill="var(--color-accent)" className="transition-transform duration-500 group-hover:-translate-x-1 group-hover:translate-y-1" />
    </svg>
  );
}

function IndexNav() {
  const { search, pathname } = useLocation();
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>("[aria-current='page']")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname]);

  return (
    <nav aria-label="Sections" className="border-t border-ink-100/6">
      <ul ref={listRef} className="mx-auto flex max-w-375 overflow-x-auto px-2 [scrollbar-width:none] sm:px-4 lg:px-6">
        {NAV_ITEMS.map((item) => (
          <li key={item.path} className="shrink-0">
            <NavLink
              to={withSharedParams(item.path, search)}
              onPointerEnter={() => prefetchRoute(item.path)}
              onFocus={() => prefetchRoute(item.path)}
              className={({ isActive }) =>
                cn(
                  "group relative flex h-10 items-center gap-2 px-3 text-[13px] transition-colors",
                  isActive ? "text-ink-50" : "text-ink-400 hover:text-ink-100",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className={cn("font-mono text-[10px] tabular", isActive ? "text-accent" : "text-ink-600 group-hover:text-ink-400")}>
                    {item.number}
                  </span>
                  <span className="xl:hidden">{item.short}</span>
                  <span className="hidden xl:inline">{item.label}</span>
                  <span
                    aria-hidden
                    className={cn(
                      "absolute inset-x-3 -bottom-px h-px origin-left bg-accent transition-transform duration-300",
                      isActive ? "scale-x-100" : "scale-x-0 group-hover:scale-x-50",
                    )}
                  />
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** A newswire of the latest High and Critical days. Pauses on hover; static when motion is reduced. */
function Wire() {
  const { search } = useLocation();
  const { data } = useOverview({});
  const alerts = data?.recent_alerts ?? [];
  // The bar keeps its height while the alerts load, so the page below never jumps down.
  if (alerts.length === 0) return <div className="h-8 border-t border-ink-100/6 bg-ink-950/60" aria-hidden />;

  const items = [...alerts, ...alerts];
  return (
    <div className="flex h-8 items-center border-t border-ink-100/6 bg-ink-950/60 text-xs">
      <p className="kicker flex h-full shrink-0 items-center gap-2 border-r border-ink-100/6 px-4 text-risk-critical sm:px-6 lg:px-8">
        <span className="relative flex size-1.5">
          <span className="absolute inset-0 animate-beacon rounded-full bg-risk-critical" />
          <span className="relative size-1.5 rounded-full bg-risk-critical" />
        </span>
        Wire
      </p>
      <div className="group relative min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_4%,black_96%,transparent)]">
        <ul className="flex w-max animate-ticker will-change-transform group-hover:[animation-play-state:paused] motion-reduce:animate-none">
          {items.map((alert, index) => (
            <li key={`${alert.user_id}-${alert.date}-${index}`} aria-hidden={index >= alerts.length || undefined}>
              <Link
                to={withSharedParams(`/users/${alert.user_id}`, search)}
                tabIndex={index >= alerts.length ? -1 : undefined}
                className="flex items-center gap-2 px-5 whitespace-nowrap text-ink-400 hover:text-ink-50"
              >
                <span className="font-mono text-[10.5px] uppercase" style={{ color: riskStyles[alert.risk_level].color }}>
                  {alert.risk_level}
                </span>
                <span className="font-mono text-ink-100">{alert.user_id}</span>
                <span className="tabular text-ink-300">{formatScore(alert.risk_score)}</span>
                <span className="text-ink-600">{formatDay(alert.date)}</span>
                {alert.top_pattern && <span className="font-mono text-[10.5px] text-ink-500">{alert.top_pattern}</span>}
                <span className="pl-3 text-ink-700" aria-hidden>
                  ◆
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
