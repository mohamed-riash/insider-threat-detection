import axios, { isAxiosError } from "axios";

const API_ROOT = `${import.meta.env.VITE_API_BASE_URL ?? ""}/api/v1`;

export const apiClient = axios.create({
  baseURL: API_ROOT,
  timeout: 30_000,
  // FastAPI reads list filters as repeated keys: risk_level=High&risk_level=Critical
  paramsSerializer: { indexes: null },
});

export type QueryParams = Record<string, string | number | boolean | string[] | undefined | null>;

export function toSearchParams(params: QueryParams) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) value.forEach((item) => search.append(key, item));
    else search.append(key, String(value));
  }
  return search;
}

export function exportUrl(params: QueryParams) {
  return `${API_ROOT}/reports/export?${toSearchParams(params).toString()}`;
}

export function describeApiError(error: unknown) {
  if (isAxiosError<{ detail?: unknown }>(error)) {
    if (!error.response) {
      return "Can't reach the API server. Make sure the FastAPI backend is running on port 8000.";
    }
    const detail = error.response.data?.detail;
    if (typeof detail === "string") return detail;
    if (error.response.status === 404) return "Nothing was found for this request.";
    if (error.response.status === 422) return "The selected filters aren't valid.";
    return `The server returned an error (${error.response.status}).`;
  }
  return "Something went wrong while loading this data.";
}

export function isNotFound(error: unknown) {
  return isAxiosError(error) && error.response?.status === 404;
}
