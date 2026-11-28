import { useCallback } from "react";
import { useSearchParams } from "react-router";

type ParamValue = string | number | boolean | string[] | null | undefined;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Page state kept in the URL so filters survive reloads, sharing and back/forward. */
export function useUrlParams() {
  const [params, setSearchParams] = useSearchParams();

  const update = useCallback(
    (changes: Record<string, ParamValue>, options: { resetPage?: boolean; pageKey?: string } = {}) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            next.delete(key);
            if (value === undefined || value === null || value === "" || value === false) continue;
            if (Array.isArray(value)) value.forEach((item) => next.append(key, item));
            else next.set(key, String(value));
          }
          if (options.resetPage !== false) next.delete(options.pageKey ?? "page");
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const getString = useCallback((key: string) => params.get(key) ?? undefined, [params]);

  const getNumber = useCallback(
    (key: string, fallback?: number) => {
      const raw = params.get(key);
      const value = raw === null ? NaN : Number(raw);
      return Number.isFinite(value) ? value : fallback;
    },
    [params],
  );

  const getPage = useCallback(
    (key = "page") => {
      const value = Number(params.get(key));
      return Number.isInteger(value) && value > 0 ? value : 1;
    },
    [params],
  );

  const getList = useCallback(
    <T extends string>(key: string, allowed: readonly T[]) =>
      params.getAll(key).filter((value): value is T => (allowed as readonly string[]).includes(value)),
    [params],
  );

  const getChoice = useCallback(
    <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
      const value = params.get(key);
      return value && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
    },
    [params],
  );

  const getDay = useCallback(
    (key: string) => {
      const value = params.get(key);
      return value && ISO_DAY.test(value) ? value : undefined;
    },
    [params],
  );

  return { params, update, getString, getNumber, getPage, getList, getChoice, getDay };
}
