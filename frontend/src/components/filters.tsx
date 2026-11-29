import { useEffect, useId, useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

const fieldClass =
  "h-8 rounded-lg border border-ink-500/20 bg-ink-900/40 text-xs text-ink-200 transition-colors focus:border-accent/50 focus:outline-none";

interface SearchFieldProps {
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  placeholder: string;
  label: string;
  className?: string;
  uppercase?: boolean;
}

/** Text filter that waits for a short pause in typing before updating the URL. */
export function SearchField({ value, onChange, placeholder, label, className, uppercase }: SearchFieldProps) {
  const [draft, setDraft] = useState(value ?? "");
  const id = useId();
  // When the value changes from outside (URL, reset), show it: adjust state during render, not in an effect.
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setDraft(value ?? "");
  }

  useEffect(() => {
    const next = draft.trim() || undefined;
    if (next === (value ?? undefined)) return;
    const timer = window.setTimeout(() => onChange(next), 300);
    return () => window.clearTimeout(timer);
  }, [draft, value, onChange]);

  return (
    <div className={cn("relative", className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-500" aria-hidden />
      <input
        id={id}
        type="search"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        className={cn(fieldClass, "w-full pr-7 pl-8 placeholder:text-ink-500", uppercase && "font-mono uppercase placeholder:font-sans placeholder:normal-case")}
      />
      {draft && (
        <button
          type="button"
          onClick={() => setDraft("")}
          aria-label="Clear search"
          className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded text-ink-500 hover:text-ink-200"
        >
          <X className="size-3" />
        </button>
      )}
    </div>
  );
}

interface SelectFieldProps<T extends string> {
  label: string;
  value: T | "";
  onChange: (value: T | "") => void;
  options: { value: T; label: string }[];
  placeholder?: string;
  className?: string;
}

export function SelectField<T extends string>({ label, value, onChange, options, placeholder, className }: SelectFieldProps<T>) {
  const id = useId();
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <label htmlFor={id} className="text-xs whitespace-nowrap text-ink-500">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value as T | "")}
        className={cn(fieldClass, "cursor-pointer pr-7 pl-2.5")}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface ToggleChipsProps<T extends string> {
  label: string;
  options: { value: T; label: ReactNode }[];
  selected: T[];
  onChange: (selected: T[]) => void;
}

export function ToggleChips<T extends string>({ label, options, selected, onChange }: ToggleChipsProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      <span className="mr-0.5 text-xs text-ink-500">{label}</span>
      {options.map((option) => {
        const active = selected.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() =>
              onChange(active ? selected.filter((value) => value !== option.value) : [...selected, option.value])
            }
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs transition-colors",
              active
                ? "border-accent/40 bg-accent/10 text-signal-200"
                : "border-ink-500/20 text-ink-400 hover:border-ink-400/40 hover:text-ink-200",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

interface NumberFieldProps {
  label: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
}

export function NumberField({ label, value, onChange, min, max, step = 0.01, placeholder }: NumberFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState(value === undefined ? "" : String(value));
  // When the value changes from outside (URL, reset), show it: adjust state during render, not in an effect.
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setDraft(value === undefined ? "" : String(value));
  }

  function commit() {
    if (draft.trim() === "") {
      if (value !== undefined) onChange(undefined);
      return;
    }
    const parsed = Number(draft);
    if (!Number.isFinite(parsed)) {
      setDraft(value === undefined ? "" : String(value));
      return;
    }
    const clamped = Math.min(max ?? parsed, Math.max(min ?? parsed, parsed));
    setDraft(String(clamped));
    if (clamped !== value) onChange(clamped);
  }

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-xs whitespace-nowrap text-ink-500">
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        value={draft}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
        }}
        className={cn(fieldClass, "tabular w-20 px-2.5 placeholder:text-ink-600")}
      />
    </div>
  );
}

interface SwitchFieldProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function SwitchField({ label, checked, onChange }: SwitchFieldProps) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink-300 select-none">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-4.5 w-8 rounded-full border transition-colors",
          checked ? "border-accent/50 bg-accent/30" : "border-ink-500/30 bg-ink-800",
        )}
      >
        <span
          className={cn(
            "absolute top-1/2 left-0.5 size-3 -translate-y-1/2 rounded-full transition-transform",
            checked ? "translate-x-3.5 bg-accent" : "bg-ink-400",
          )}
        />
      </button>
      {label}
    </label>
  );
}

export function FilterBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2.5 border-b border-ink-500/10 px-5 pb-4", className)}>
      {children}
    </div>
  );
}
