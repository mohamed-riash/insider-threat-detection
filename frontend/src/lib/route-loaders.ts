// Code for each page, keyed by route path. App uses these for the lazy routes, and the
// navigation calls prefetchRoute on hover or focus so the chunk is usually ready by the click.
export const routeLoaders = {
  "/dashboard": () => import("@/pages/overview/overview-page"),
  "/risk": () => import("@/pages/risk/risk-page"),
  "/users": () => import("@/pages/users/users-page"),
  "/users/:userId": () => import("@/pages/users/user-detail-page"),
  "/anomalies": () => import("@/pages/anomalies/anomalies-page"),
  "/clustering": () => import("@/pages/clustering/clustering-page"),
  "/association": () => import("@/pages/association/association-page"),
  "/analytics": () => import("@/pages/analytics/analytics-page"),
  "/evaluation": () => import("@/pages/evaluation/evaluation-page"),
  "/reports": () => import("@/pages/reports/reports-page"),
};

const requested = new Set<string>();

export function prefetchRoute(path: string) {
  const [pathname = ""] = path.split("?");
  const key = (/^\/users\/[^/]+$/.test(pathname) ? "/users/:userId" : pathname) as keyof typeof routeLoaders;
  const load = routeLoaders[key];
  if (!load || requested.has(key)) return;
  requested.add(key);
  // A failed prefetch is retried by the route itself when it is opened.
  void load().catch(() => requested.delete(key));
}
