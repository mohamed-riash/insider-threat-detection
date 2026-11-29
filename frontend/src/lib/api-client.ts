const API_ROOT = `${import.meta.env.VITE_API_BASE_URL ?? ""}/api/v1`;
const TIMEOUT_MS = 30_000;

export type QueryParams = Record<string, string | number | boolean | string[] | undefined | null>;

/** A response the API answered with a non-2xx status. Network failures stay plain errors. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: unknown,
  ) {
    super(`API request failed with status ${status}`);
    this.name = "ApiError";
  }
}

// FastAPI reads list filters as repeated keys: risk_level=High&risk_level=Critical
export function toSearchParams(params: QueryParams) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) value.forEach((item) => search.append(key, item));
    else search.append(key, String(value));
  }
  return search;
}

export async function apiGet<T>(path: string, params?: QueryParams, signal?: AbortSignal): Promise<T> {
  const query = params ? toSearchParams(params).toString() : "";
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const response = await fetch(`${API_ROOT}${path}${query ? `?${query}` : ""}`, {
    headers: { Accept: "application/json" },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    throw new ApiError(response.status, body?.detail);
  }
  return (await response.json()) as T;
}

export function exportUrl(params: QueryParams) {
  return `${API_ROOT}/reports/export?${toSearchParams(params).toString()}`;
}

export function describeApiError(error: unknown) {
  if (error instanceof ApiError) {
    if (typeof error.detail === "string") return error.detail;
    if (error.status === 404) return "Nothing was found for this request.";
    if (error.status === 422) return "The selected filters aren't valid.";
    return `The server returned an error (${error.status}).`;
  }
  if (error instanceof TypeError || (error instanceof DOMException && error.name === "TimeoutError")) {
    return "Can't reach the API server. Make sure the FastAPI backend is running on port 8000.";
  }
  return "Something went wrong while loading this data.";
}

export function isNotFound(error: unknown) {
  return error instanceof ApiError && error.status === 404;
}
