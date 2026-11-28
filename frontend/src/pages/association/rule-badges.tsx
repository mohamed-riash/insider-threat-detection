import { cn } from "@/lib/utils";
import type { RuleStrength, RuleTheme } from "@/types/api";

const strengthStyles: Record<RuleStrength, string> = {
  Strong: "border-accent/40 bg-accent/10 text-signal-200",
  Moderate: "border-ink-400/30 bg-ink-500/10 text-ink-200",
  Weak: "border-ink-500/25 text-ink-400",
};

export function StrengthBadge({ strength }: { strength: RuleStrength }) {
  return (
    <span
      title={strength === "Strong" ? "Lift ≥ 5" : strength === "Moderate" ? "Lift 2–5" : "Lift below 2"}
      className={cn("inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap", strengthStyles[strength])}
    >
      {strength}
    </span>
  );
}

export function ThemeBadge({ theme }: { theme: RuleTheme }) {
  return (
    <span className="inline-flex rounded-full border border-ink-500/25 bg-ink-800/60 px-2 py-0.5 text-[11px] whitespace-nowrap text-ink-300">
      {theme}
    </span>
  );
}
