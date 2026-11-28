import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Bell, Menu, Search } from "lucide-react";
import { useOverview } from "@/api/queries";
import { RiskBadge } from "@/components/risk-badge";
import { Button } from "@/components/ui/button";
import { findNavItem, withSharedParams } from "@/components/layout/navigation";
import { formatDay, formatScore } from "@/lib/format";
import { cn } from "@/lib/utils";

const USER_ID = /^[A-Z]{3}\d{4}$/;

interface TopbarProps {
  onOpenMenu: () => void;
  menuOpen: boolean;
}

export function Topbar({ onOpenMenu, menuOpen }: TopbarProps) {
  const { pathname } = useLocation();
  const page = findNavItem(pathname);

  return (
    <header className="glass-strong sticky top-0 z-20 flex h-16 items-center gap-3 border-b px-4 sm:px-6 print:hidden">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onOpenMenu}
        aria-label="Open navigation"
        aria-controls="app-sidebar"
        aria-expanded={menuOpen}
      >
        <Menu />
      </Button>

      <div className="min-w-0 flex-1">
        <h1 className="truncate text-base font-semibold text-slate-50 sm:text-lg">{page?.label ?? "Not found"}</h1>
        {page && <p className="hidden truncate text-xs text-slate-400 md:block">{page.description}</p>}
      </div>

      <UserSearch />
      <Notifications />
    </header>
  );
}

function UserSearch() {
  const navigate = useNavigate();
  const { search } = useLocation();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const userId = value.trim().toUpperCase();
    if (!userId) return;
    if (!USER_ID.test(userId)) {
      setError("User IDs look like DLM0051");
      return;
    }
    setError(null);
    setValue("");
    navigate(withSharedParams(`/users/${userId}`, search));
  }

  return (
    <form role="search" onSubmit={handleSubmit} className="relative hidden sm:block">
      <label htmlFor="user-search" className="sr-only">
        Search by user ID
      </label>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500" aria-hidden />
      <input
        id="user-search"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          if (error) setError(null);
        }}
        placeholder="Search user ID…"
        autoComplete="off"
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          "h-9 w-44 rounded-lg border bg-slate-900/50 pr-3 pl-9 font-mono text-sm text-slate-100 uppercase placeholder:font-sans placeholder:text-slate-500 placeholder:normal-case transition-[width,border-color] focus:w-56 focus:outline-none md:w-56 md:focus:w-64",
          error ? "border-risk-critical/60" : "border-slate-500/20 focus:border-accent/50",
        )}
      />
      {error && (
        <p
          id={errorId}
          role="alert"
          className="glass absolute top-full right-0 mt-2 rounded-lg px-3 py-2 text-xs whitespace-nowrap text-red-300"
        >
          {error}
        </p>
      )}
    </form>
  );
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { search } = useLocation();
  const { data } = useOverview({});
  const critical = data?.recent_alerts.filter((alert) => alert.risk_level === "Critical") ?? [];
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    function handlePointer(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={critical.length ? `Notifications, ${critical.length} critical alerts` : "Notifications"}
      >
        <Bell />
        {critical.length > 0 && (
          <span className="absolute top-2 right-2 size-2 rounded-full bg-risk-critical ring-2 ring-surface" />
        )}
      </Button>

      {open && (
        <div
          id={panelId}
          className="glass glass-strong animate-fade-in absolute top-full right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-slate-500/10 px-4 py-3">
            <p className="text-sm font-semibold text-slate-100">Latest critical days</p>
            {data && <span className="text-xs text-slate-500">up to {formatDay(data.period.dataset_end_date)}</span>}
          </div>
          {critical.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-400">No critical days to review.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-slate-500/10 overflow-y-auto">
              {critical.map((alert) => (
                <li key={`${alert.user_id}-${alert.date}`}>
                  <Link
                    to={withSharedParams(`/users/${alert.user_id}`, search)}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-700/30"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-sm text-slate-100">{alert.user_id}</p>
                      <p className="text-xs text-slate-500">{formatDay(alert.date)}</p>
                    </div>
                    <span className="tabular text-sm font-semibold text-slate-200">{formatScore(alert.risk_score)}</span>
                    <RiskBadge level={alert.risk_level} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
