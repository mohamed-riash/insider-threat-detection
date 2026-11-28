import { lazy, Suspense, type ComponentType } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { AppLayout } from "@/components/layout/app-layout";
import { PageSkeleton } from "@/components/page-shell";
import { NotFoundPage } from "@/pages/not-found-page";

function page<T extends Record<string, ComponentType>>(load: () => Promise<T>, name: keyof T) {
  const Component = lazy(() => load().then((module) => ({ default: module[name] as ComponentType })));
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Component />
    </Suspense>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={page(() => import("@/pages/overview/overview-page"), "OverviewPage")} />
          <Route path="/risk" element={page(() => import("@/pages/risk/risk-page"), "RiskPage")} />
          <Route path="/users" element={page(() => import("@/pages/users/users-page"), "UsersPage")} />
          <Route path="/users/:userId" element={page(() => import("@/pages/users/user-detail-page"), "UserDetailPage")} />
          <Route path="/anomalies" element={page(() => import("@/pages/anomalies/anomalies-page"), "AnomaliesPage")} />
          <Route path="/clustering" element={page(() => import("@/pages/clustering/clustering-page"), "ClusteringPage")} />
          <Route path="/association" element={page(() => import("@/pages/association/association-page"), "AssociationPage")} />
          <Route path="/analytics" element={page(() => import("@/pages/analytics/analytics-page"), "AnalyticsPage")} />
          <Route path="/reports" element={page(() => import("@/pages/reports/reports-page"), "ReportsPage")} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
