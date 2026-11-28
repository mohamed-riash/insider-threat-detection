import { NavLink, useLocation } from "react-router";
import { PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { useHealth } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { NAV_ITEMS, withSharedParams } from "@/components/layout/navigation";
import { formatDay } from "@/lib/format";
import { cn } from "@/lib/utils";

const APP_VERSION = "0.1.0";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, onCloseMobile }: SidebarProps) {
  return (
    <>
      <div
        aria-hidden
        onClick={onCloseMobile}
        className={cn(
          "fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm transition-opacity lg:hidden",
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <aside
        id="app-sidebar"
        aria-label="Main navigation"
        className={cn(
          "glass-strong fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r transition-[transform,width] duration-300 ease-out print:hidden",
          "lg:sticky lg:top-0 lg:z-30 lg:h-dvh lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
          collapsed ? "lg:w-19" : "lg:w-64",
        )}
      >
        <div className={cn("flex h-16 items-center gap-3 px-5", collapsed && "lg:justify-center lg:px-0")}>
          <Logo />
          <div className={cn("min-w-0 leading-tight", collapsed && "lg:hidden")}>
            <p className="truncate text-sm font-semibold text-slate-50">Insider Threat</p>
            <p className="truncate text-xs text-slate-400">Detection Dashboard</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto lg:hidden"
            onClick={onCloseMobile}
            aria-label="Close navigation"
          >
            <X />
          </Button>
        </div>

        <NavList collapsed={collapsed} />

        <SidebarFooter collapsed={collapsed} />

        <div className={cn("hidden border-t border-slate-500/10 p-3 lg:block", collapsed && "lg:px-2")}>
          <Button
            variant="ghost"
            size="sm"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn("w-full justify-start text-slate-400", collapsed && "justify-center")}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            {!collapsed && "Collapse"}
          </Button>
        </div>
      </aside>
    </>
  );
}

function NavList({ collapsed }: { collapsed: boolean }) {
  const { search } = useLocation();

  return (
    <nav className="flex-1 overflow-y-auto px-3 py-2">
      <ul className="space-y-1">
        {NAV_ITEMS.map(({ label, path, icon: Icon }) => (
          <li key={path}>
            <NavLink
              to={withSharedParams(path, search)}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                cn(
                  "group relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
                  collapsed && "lg:justify-center lg:px-0",
                  isActive
                    ? "bg-accent/10 font-medium text-cyan-200"
                    : "text-slate-400 hover:bg-slate-700/30 hover:text-slate-100",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden
                      className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent shadow-[0_0_8px_var(--color-accent)]"
                    />
                  )}
                  <Icon className="size-4.5 shrink-0" aria-hidden />
                  <span className={cn("truncate", collapsed && "lg:sr-only")}>{label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function SidebarFooter({ collapsed }: { collapsed: boolean }) {
  const health = useHealth();
  const online = health.isSuccess && !health.isError;
  const status = health.isPending ? "Connecting…" : online ? "API online" : "API unreachable";

  return (
    <div className={cn("border-t border-slate-500/10 px-5 py-4", collapsed && "lg:px-0")}>
      <div
        className={cn("flex items-center gap-2.5", collapsed && "lg:justify-center")}
        title={collapsed ? status : undefined}
        role="status"
      >
        <span className="relative flex size-2.5 shrink-0">
          {online && (
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-risk-low opacity-50" />
          )}
          <span
            className={cn(
              "relative inline-flex size-2.5 rounded-full",
              health.isPending ? "bg-slate-500" : online ? "bg-risk-low" : "bg-risk-critical",
            )}
          />
        </span>
        <span className={cn("text-xs font-medium text-slate-300", collapsed && "lg:sr-only")}>{status}</span>
      </div>
      <dl className={cn("mt-3 space-y-1 text-[11px] text-slate-500", collapsed && "lg:hidden")}>
        {health.data && (
          <div className="flex justify-between gap-2">
            <dt>Data</dt>
            <dd className="tabular text-slate-400">
              {formatDay(health.data.dataset_start_date)} – {formatDay(health.data.dataset_end_date)}
            </dd>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <dt>Version</dt>
          <dd className="tabular text-slate-400">
            UI {APP_VERSION}
            {health.data && ` · API ${health.data.version}`}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function Logo() {
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-accent/25 bg-accent/10">
      <svg viewBox="0 0 24 24" className="size-5 text-accent" fill="none" aria-hidden>
        <path
          d="M12 3l7 2.7v5.1c0 4.3-2.9 7.9-7 9.2-4.1-1.3-7-4.9-7-9.2V5.7L12 3z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="11" r="2.3" fill="currentColor" />
      </svg>
    </span>
  );
}
