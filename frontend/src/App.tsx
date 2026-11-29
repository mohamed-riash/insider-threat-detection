import { lazy, Suspense, type ComponentType } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { AppLayout } from "@/components/layout/app-layout";
import { PageSkeleton } from "@/components/page-shell";
import { routeLoaders as load } from "@/lib/route-loaders";
import { NotFoundPage } from "@/pages/not-found-page";

function page<T extends Record<string, ComponentType>>(loader: () => Promise<T>, name: keyof T) {
  const Component = lazy(() => loader().then((module) => ({ default: module[name] as ComponentType })));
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
          <Route path="/dashboard" element={page(load["/dashboard"], "OverviewPage")} />
          <Route path="/risk" element={page(load["/risk"], "RiskPage")} />
          <Route path="/users" element={page(load["/users"], "UsersPage")} />
          <Route path="/users/:userId" element={page(load["/users/:userId"], "UserDetailPage")} />
          <Route path="/anomalies" element={page(load["/anomalies"], "AnomaliesPage")} />
          <Route path="/clustering" element={page(load["/clustering"], "ClusteringPage")} />
          <Route path="/association" element={page(load["/association"], "AssociationPage")} />
          <Route path="/analytics" element={page(load["/analytics"], "AnalyticsPage")} />
          <Route path="/evaluation" element={page(load["/evaluation"], "EvaluationPage")} />
          <Route path="/reports" element={page(load["/reports"], "ReportsPage")} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
