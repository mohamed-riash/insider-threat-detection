import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { ArrowRight, CornerDownLeft, Search } from "lucide-react";
import { useRadar } from "@/api/queries";
import { NAV_ITEMS, withSharedParams } from "@/components/layout/navigation";
import { formatScore } from "@/lib/format";
import { riskStyles } from "@/lib/risk";
import { cn } from "@/lib/utils";
import type { RiskLevel } from "@/types/api";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface Result {
  id: string;
  kind: "page" | "user";
  title: string;
  meta: string;
  path: string;
  level?: RiskLevel;
}

const USER_ID = /^[A-Z]{3}\d{4}$/;
const MAX_USERS = 7;

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const navigate = useNavigate();
  const { search } = useLocation();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const radar = useRadar();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setQuery("");
      setActive(0);
      dialog.showModal();
      requestAnimationFrame(() => inputRef.current?.focus());
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const results = useMemo<Result[]>(() => {
    const term = query.trim().toLowerCase();
    const pages: Result[] = NAV_ITEMS.filter(
      (item) => !term || item.label.toLowerCase().includes(term) || item.short.toLowerCase().includes(term),
    ).map((item) => ({
      id: item.path,
      kind: "page",
      title: item.label,
      meta: item.number,
      path: item.path,
    }));

    const upper = term.toUpperCase();
    const users = term
      ? (radar.data?.items ?? [])
          .filter((user) => user.user_id.includes(upper))
          .toSorted((a, b) => Number(b.user_id.startsWith(upper)) - Number(a.user_id.startsWith(upper)) || b.risk_score - a.risk_score)
          .slice(0, MAX_USERS)
      : (radar.data?.items ?? []).toSorted((a, b) => b.risk_score - a.risk_score).slice(0, 5);

    const userResults: Result[] = users.map((user) => ({
      id: user.user_id,
      kind: "user",
      title: user.user_id,
      meta: `${formatScore(user.risk_score)} · cluster ${user.cluster_id}`,
      path: `/users/${user.user_id}`,
      level: user.risk_level,
    }));

    if (USER_ID.test(upper) && !userResults.some((result) => result.id === upper)) {
      userResults.unshift({ id: upper, kind: "user", title: upper, meta: "Open profile", path: `/users/${upper}` });
    }
    return term ? [...userResults, ...pages] : [...pages, ...userResults];
  }, [query, radar.data]);

  const current = Math.min(active, Math.max(results.length - 1, 0));

  function go(result: Result | undefined) {
    if (!result) return;
    onClose();
    navigate(withSharedParams(result.path, search));
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label="Find a user or page"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="panel panel-solid mx-auto mt-[12vh] w-[min(620px,calc(100vw-2rem))] overflow-hidden p-0 text-ink-200 backdrop:bg-ink-950/75 backdrop:backdrop-blur-[2px] open:animate-fade-in"
    >
      <div className="flex items-center gap-3 border-b border-ink-100/10 px-4">
        <Search className="size-4 text-ink-500" aria-hidden />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((index) => (results.length ? (index + 1) % results.length : 0));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((index) => (results.length ? (index - 1 + results.length) % results.length : 0));
            } else if (event.key === "Enter") {
              event.preventDefault();
              go(results[current]);
            }
          }}
          placeholder="User ID like DLM0051, or a section"
          spellCheck={false}
          autoComplete="off"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={results[current] ? `${listId}-${current}` : undefined}
          className="h-13 flex-1 bg-transparent text-[15px] text-ink-50 placeholder:text-ink-600 focus:outline-none"
        />
        <kbd className="rounded-xs border border-ink-100/12 px-1.5 font-mono text-[10px] text-ink-500">Esc</kbd>
      </div>

      <ul id={listId} role="listbox" aria-label="Results" className="max-h-[52vh] overflow-y-auto py-2">
        {results.length === 0 && <li className="px-4 py-8 text-center text-sm text-ink-500">Nothing matches “{query}”.</li>}
        {results.map((result, index) => {
          const first = index === 0 || results[index - 1]!.kind !== result.kind;
          return (
            <li key={`${result.kind}-${result.id}`} role="presentation">
              {first && (
                <p className="kicker px-4 pt-2 pb-1.5 text-ink-600" aria-hidden>
                  {result.kind === "page" ? "Sections" : query ? "People" : "Highest risk right now"}
                </p>
              )}
              <div
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === current}
                onMouseMove={() => setActive(index)}
                onClick={() => go(result)}
                className={cn(
                  "mx-2 flex cursor-pointer items-center gap-3 rounded-xs px-3 py-2 text-sm",
                  index === current ? "bg-ink-100/7 text-ink-50" : "text-ink-300",
                )}
              >
                {result.kind === "page" ? (
                  <span className="w-6 font-mono text-[10px] text-ink-600">{result.meta}</span>
                ) : (
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: result.level ? riskStyles[result.level].color : "var(--color-ink-600)" }}
                    aria-hidden
                  />
                )}
                <span className={cn("flex-1", result.kind === "user" && "font-mono")}>{result.title}</span>
                {result.kind === "user" && (
                  <span className="tabular text-xs text-ink-500">
                    {result.level && <span className="mr-2 uppercase">{result.level}</span>}
                    {result.meta}
                  </span>
                )}
                {index === current ? (
                  <CornerDownLeft className="size-3.5 text-accent" aria-hidden />
                ) : (
                  <ArrowRight className="size-3.5 text-ink-700" aria-hidden />
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </dialog>
  );
}
