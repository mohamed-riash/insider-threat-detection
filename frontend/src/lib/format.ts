const integer = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 });

export function formatInteger(value: number) {
  return integer.format(value);
}

export function formatCompact(value: number) {
  return compact.format(value);
}

export function formatScore(value: number | null | undefined) {
  return value == null ? "—" : value.toFixed(1);
}

export function formatPercent(value: number, digits = 1) {
  if (value > 0 && value < 10 ** -digits) return `<${(10 ** -digits).toFixed(digits)}%`;
  return `${value.toFixed(digits)}%`;
}

// API dates are plain ISO days (YYYY-MM-DD). Parse them as UTC so the day never shifts.
function parseDay(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function dayParts(iso: string) {
  const date = parseDay(iso);
  return {
    day: String(date.getUTCDate()).padStart(2, "0"),
    month: MONTHS[date.getUTCMonth()]!,
    year: date.getUTCFullYear(),
  };
}

export function formatDay(iso: string) {
  const { day, month, year } = dayParts(iso);
  return `${day} ${month} ${year}`;
}

export function formatShortDay(iso: string) {
  const { day, month } = dayParts(iso);
  return `${day} ${month}`;
}

export function formatMonth(iso: string) {
  const { month, year } = dayParts(iso);
  return `${month} ${String(year).slice(2)}`;
}

export function shiftDay(iso: string, days: number) {
  const date = parseDay(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function daysBetween(startIso: string, endIso: string) {
  return Math.round((parseDay(endIso).getTime() - parseDay(startIso).getTime()) / 86_400_000) + 1;
}
