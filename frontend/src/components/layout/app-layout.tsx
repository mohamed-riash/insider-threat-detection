import { useEffect, useState } from "react";
import { Outlet, useLocation, useParams } from "react-router";
import { useHealth } from "@/api/queries";
import { CommandPalette } from "@/components/layout/command-palette";
import { Masthead } from "@/components/layout/masthead";
import { findNavItem } from "@/components/layout/navigation";
import { formatDay } from "@/lib/format";

const APP_VERSION = "0.2.0";

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

export function AppLayout() {
  const [commandOpen, setCommandOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      } else if (event.key === "/" && !isTyping(event.target)) {
        event.preventDefault();
        setCommandOpen(true);
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, []);

  // Close the command palette when the page changes (state adjusted during render, not in an effect).
  const [shownPath, setShownPath] = useState(pathname);
  // The entrance animation only plays when moving between pages; on first load it would hide the content for 0.6s.
  const [navigated, setNavigated] = useState(false);
  if (pathname !== shownPath) {
    setShownPath(pathname);
    setNavigated(true);
    setCommandOpen(false);
  }

  // Scrolling is a side effect on the window, so it stays in an effect keyed on the page.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:text-ink-950"
      >
        Skip to content
      </a>
      <Masthead onOpenCommand={() => setCommandOpen(true)} />
      <main id="main" className="mx-auto w-full max-w-375 flex-1 px-4 pt-8 pb-16 sm:px-6 lg:px-8 print:p-0">
        <PageHeader />
        <div key={pathname} className={navigated ? "animate-rise" : undefined}>
          <Outlet />
        </div>
      </main>
      <Colophon />
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
}

function PageHeader() {
  const { pathname } = useLocation();
  const { userId } = useParams();
  const item = findNavItem(pathname);
  // The overview opens with its own headline.
  if (!item || item.path === "/dashboard") return null;

  return (
    <header className="mb-8 grid gap-x-10 gap-y-3 border-b border-ink-100/10 pb-7 md:grid-cols-[auto_1fr] md:items-end print:hidden">
      <div className="flex items-end gap-4">
        <span className="pb-1.5 font-mono text-[11px] text-accent tabular">§{item.number}</span>
        <h1 className="font-display text-[42px] leading-[0.95] tracking-[-0.01em] text-ink-50 sm:text-[56px]">
          {userId ? (
            <>
              Case <span className="font-mono text-[0.6em] tracking-normal text-accent">{userId.toUpperCase()}</span>
            </>
          ) : (
            item.label
          )}
        </h1>
      </div>
      <p className="max-w-xl text-sm leading-relaxed text-ink-400 md:justify-self-end md:text-right">{item.description}</p>
    </header>
  );
}

function Colophon() {
  const health = useHealth();
  return (
    <footer className="border-t border-ink-100/10 print:hidden">
      <div className="kicker mx-auto flex max-w-375 flex-wrap items-center gap-x-6 gap-y-2 px-4 py-6 text-ink-600 sm:px-6 lg:px-8">
        <span className="text-ink-400">Insider Threat Detection</span>
        <span>CERT insider threat dataset r4.2</span>
        {health.data && (
          <span>
            Data {formatDay(health.data.dataset_start_date)} — {formatDay(health.data.dataset_end_date)}
          </span>
        )}
        <span className="sm:ml-auto">
          UI {APP_VERSION}
          {health.data && ` · API ${health.data.version}`}
        </span>
        <span>
          Press <kbd className="font-mono text-ink-400">/</kbd> to search
        </span>
      </div>
    </footer>
  );
}
