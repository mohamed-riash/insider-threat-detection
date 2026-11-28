import { useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { createColumnHelper } from "@tanstack/react-table";
import { Activity, CalendarDays, Gauge, Network, PieChart, X } from "lucide-react";
import { useCluster, useClusterMembers, useClusters } from "@/api/queries";
import { clusterColor } from "@/components/charts/chart-theme";
import { DataTable, tableFeatureSet, type SortState } from "@/components/data-table";
import { ExportButton } from "@/components/export-button";
import { FilterBar, SearchField, SwitchField } from "@/components/filters";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { withSharedParams } from "@/components/layout/navigation";
import { LevelBreakdown } from "@/components/level-breakdown";
import { Page, QueryContent } from "@/components/page-shell";
import { Pagination } from "@/components/pagination";
import { RiskBadge } from "@/components/risk-badge";
import { ScoreBar } from "@/components/score-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useUrlParams } from "@/hooks/use-url-params";
import { formatCompact, formatDay, formatInteger, formatPercent, formatScore } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ClusterDetail, ClusterMember, ClusterMembersParams, ClustersResponse, ClusterSummary } from "@/types/api";
import { ClusterSizeCard, EvaluationCard, FeatureHeatmapCard, PcaCard } from "./clustering-charts";

const MEMBER_SORTS = ["risk_score", "date", "user_id"] as const;
const column = createColumnHelper<typeof tableFeatureSet, ClusterMember>();

export function ClusteringPage() {
  const url = useUrlParams();
  const clusters = useClusters();
  const selectedRaw = url.getNumber("cluster");
  const known = clusters.data?.clusters.map((cluster) => cluster.cluster_id) ?? [];
  const selected = selectedRaw !== undefined && known.includes(selectedRaw) ? selectedRaw : null;

  const select = (id: number | null) => {
    url.update({ cluster: id === null ? undefined : id, member_search: undefined, anomalies: undefined, member_page: undefined });
    if (id !== null) requestAnimationFrame(() => document.getElementById("cluster-detail")?.scrollIntoView({ behavior: "smooth" }));
  };

  return (
    <Page>
      <p className="text-xs text-slate-500">
        K-Means was trained once on every user-day, so this page always covers the full dataset and ignores the date
        filter.
      </p>
      <QueryContent {...clusters}>
        {(data) => (
          <>
            <ClusteringKpis data={data} />
            {data.evaluation && <EvaluationCard evaluation={data.evaluation} />}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <div className="min-w-0 xl:col-span-2">
                <PcaCard pca={data.pca} selected={selected} />
              </div>
              <ClusterSizeCard clusters={data.clusters} selected={selected} onSelect={select} />
            </div>
            <FeatureHeatmapCard data={data} onSelect={select} />
            <ClusterProfiles clusters={data.clusters} selected={selected} onSelect={select} />
            {selected !== null && <ClusterDetailSection clusterId={selected} clusters={data.clusters} onClose={() => select(null)} />}
          </>
        )}
      </QueryContent>
    </Page>
  );
}

function ClusteringKpis({ data }: { data: ClustersResponse }) {
  const totalDays = data.clusters.reduce((sum, cluster) => sum + cluster.user_days, 0);
  const largest = [...data.clusters].sort((a, b) => b.user_days - a.user_days)[0]!;
  const riskiest = [...data.clusters].sort((a, b) => b.average_risk - a.average_risk)[0]!;
  return (
    <KpiGrid label="Clustering indicators">
      <KpiCard label="Clusters" value={String(data.evaluation?.selected_k ?? data.clusters.length)} icon={Network} hint="K-Means, K chosen by elbow and silhouette" />
      <KpiCard label="User-days" value={formatInteger(totalDays)} icon={CalendarDays} hint="Every day is assigned to one cluster" />
      <KpiCard
        label="Silhouette"
        value={data.evaluation ? data.evaluation.final_silhouette.toFixed(3) : "—"}
        icon={Gauge}
        hint="Higher means better separated (−1 to 1)"
      />
      <KpiCard
        label="Largest cluster"
        value={formatPercent(largest.share_percent)}
        icon={PieChart}
        hint={`Cluster ${largest.cluster_id} · ${formatInteger(largest.users)} users`}
      />
      <KpiCard
        label="Highest average risk"
        value={formatScore(riskiest.average_risk)}
        icon={Activity}
        tone="high"
        hint={`Cluster ${riskiest.cluster_id} · ${formatPercent(riskiest.anomaly_rate_percent)} anomaly rate`}
      />
    </KpiGrid>
  );
}

function ClusterProfiles({ clusters, selected, onSelect }: { clusters: ClusterSummary[]; selected: number | null; onSelect: (id: number) => void }) {
  return (
    <section aria-labelledby="cluster-profiles-title">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="cluster-profiles-title" className="text-[15px] font-semibold text-slate-100">
          Cluster profiles
        </h2>
        <p className="text-xs text-slate-500">Select a cluster to see its members and how it compares</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {clusters.map((cluster) => (
          <button
            key={cluster.cluster_id}
            type="button"
            aria-pressed={selected === cluster.cluster_id}
            onClick={() => onSelect(cluster.cluster_id)}
            className={cn(
              "glass flex flex-col gap-3 p-4 text-left transition-[border-color,transform] hover:-translate-y-0.5 hover:border-slate-400/25",
              selected === cluster.cluster_id && "border-accent/50 ring-1 ring-accent/30",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-50">
                <span className="size-3 rounded-sm" style={{ backgroundColor: clusterColor(cluster.cluster_id) }} aria-hidden />
                Cluster {cluster.cluster_id}
              </span>
              <span className="tabular text-xs text-slate-400">{formatPercent(cluster.share_percent)} of days</span>
            </div>
            <p className="min-h-10 text-xs leading-relaxed text-slate-300">{cluster.description}</p>
            <dl className="tabular grid grid-cols-3 gap-2 border-t border-slate-500/10 pt-3 text-xs">
              <Stat label="Users" value={formatInteger(cluster.users)} />
              <Stat label="Avg risk" value={formatScore(cluster.average_risk)} />
              <Stat label="Anomalies" value={formatPercent(cluster.anomaly_rate_percent)} />
            </dl>
          </button>
        ))}
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-100">{value}</dd>
    </div>
  );
}

function ClusterDetailSection({ clusterId, clusters, onClose }: { clusterId: number; clusters: ClusterSummary[]; onClose: () => void }) {
  const detail = useCluster(clusterId);
  const { search } = useLocation();
  const data = detail.data?.cluster_id === clusterId ? detail.data : undefined;

  return (
    <section id="cluster-detail" aria-label={`Cluster ${clusterId} details`} className="flex scroll-mt-20 flex-col gap-6">
      <Card className="flex-row flex-wrap items-center gap-4 p-5">
        <span className="size-4 rounded" style={{ backgroundColor: clusterColor(clusterId) }} aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-slate-50">Cluster {clusterId}</h2>
          {data ? <p className="text-sm text-slate-300">{data.description}</p> : <Skeleton className="mt-1 h-4 w-72" />}
        </div>
        {data && (
          <div className="flex flex-wrap gap-1.5">
            {data.traits.slice(0, 5).map((trait) => (
              <span
                key={trait.feature}
                className={cn(
                  "rounded-full border px-2 py-0.5 text-xs",
                  trait.z_score > 0 ? "border-orange-400/30 bg-orange-500/10 text-orange-200" : "border-sky-400/30 bg-sky-500/10 text-sky-200",
                )}
              >
                {trait.z_score > 0 ? "▲" : "▼"} {trait.label}
              </span>
            ))}
          </div>
        )}
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close cluster details">
          <X />
        </Button>
      </Card>

      {!data ? (
        <Skeleton className="h-80 w-full rounded-2xl" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2">
              <FeatureComparisonCard detail={data} />
            </div>
            <div className="flex flex-col gap-6">
              <Card>
                <CardHeader title="Risk levels in this cluster" description={`${formatInteger(data.user_days)} user-days`} />
                <CardContent>
                  <LevelBreakdown items={data.level_distribution} unit="user-days" />
                </CardContent>
              </Card>
              <Card>
                <CardHeader title="Most frequent users" description="Users with the most days in this cluster" />
                <CardContent className="px-2 pt-2">
                  <ul className="divide-y divide-slate-500/10">
                    {data.top_users.map((user) => (
                      <li key={user.user_id}>
                        <Link
                          to={withSharedParams(`/users/${user.user_id}`, search)}
                          className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-700/25"
                        >
                          <span className="flex-1 font-mono text-sm text-slate-100">{user.user_id}</span>
                          <span className="tabular text-xs text-slate-400">{formatInteger(user.days)} days</span>
                          <RiskBadge level={user.risk_level} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </div>
          </div>
          <ComparisonCard clusters={clusters} selected={clusterId} />
          <MembersCard clusterId={clusterId} />
        </>
      )}
    </section>
  );
}

function FeatureComparisonCard({ detail }: { detail: ClusterDetail }) {
  return (
    <Card>
      <CardHeader title="Average features" description="Cluster average per day against the average over all user-days" />
      <CardContent className="grid gap-x-8 gap-y-2.5 md:grid-cols-2">
        {detail.features.map((feature) => {
          const ratio = feature.overall_mean > 0 ? feature.cluster_mean / feature.overall_mean : null;
          const elevated = ratio !== null && ratio >= 2;
          const low = ratio !== null && ratio <= 0.5;
          return (
            <div key={feature.feature} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
              <span className="truncate text-slate-300" title={feature.label}>
                {feature.label}
              </span>
              <span className="tabular text-xs text-slate-400">
                <span className="text-slate-100">{formatCompact(feature.cluster_mean)}</span> vs {formatCompact(feature.overall_mean)}
                <span
                  className={cn(
                    "ml-2 inline-block w-12 rounded px-1 text-right",
                    elevated ? "bg-orange-500/15 text-orange-300" : low ? "bg-sky-500/15 text-sky-300" : "text-slate-500",
                  )}
                >
                  {ratio === null ? "—" : `${ratio.toFixed(1)}×`}
                </span>
              </span>
              <div className="relative col-span-2 h-1 rounded-full bg-slate-700/40">
                <div
                  className={cn("h-full rounded-full", elevated ? "bg-orange-400" : low ? "bg-sky-400" : "bg-slate-400/70")}
                  style={{ width: `${ratio === null ? 0 : Math.min(ratio / 3, 1) * 100}%` }}
                />
                <span className="absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-slate-300/60" style={{ left: "33.3%" }} aria-hidden />
              </div>
            </div>
          );
        })}
        <p className="text-xs text-slate-500 md:col-span-2">
          The tick marks the overall average (1×); bars are capped at 3×. Orange is at least twice the average, blue at most half.
        </p>
      </CardContent>
    </Card>
  );
}

function ComparisonCard({ clusters, selected }: { clusters: ClusterSummary[]; selected: number }) {
  return (
    <Card>
      <CardHeader title="Compared with other clusters" description="Key figures for every cluster; the selected one is highlighted" />
      <CardContent className="px-0 pb-2">
        <div className="overflow-x-auto">
          <table className="w-full min-w-190 text-sm">
            <thead>
              <tr className="border-b border-slate-500/10 text-xs text-slate-400">
                {["Cluster", "User-days", "Users", "Share", "Avg risk", "High/critical days", "Anomaly rate", "Avg deviation"].map((label, index) => (
                  <th key={label} scope="col" className={cn("px-3 py-2.5 font-medium first:pl-5 last:pr-5", index === 0 ? "text-left" : "text-right")}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular divide-y divide-slate-500/10">
              {clusters.map((cluster) => (
                <tr key={cluster.cluster_id} className={cn(cluster.cluster_id === selected && "bg-accent/7")}>
                  <td className="py-2.5 pr-3 pl-5">
                    <span className="flex items-center gap-2 text-slate-100">
                      <span className="size-2.5 rounded-sm" style={{ backgroundColor: clusterColor(cluster.cluster_id) }} aria-hidden />
                      Cluster {cluster.cluster_id}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{formatInteger(cluster.user_days)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{formatInteger(cluster.users)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{formatPercent(cluster.share_percent)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-100">{formatScore(cluster.average_risk)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{formatInteger(cluster.high_critical_days)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{formatPercent(cluster.anomaly_rate_percent)}</td>
                  <td className="py-2.5 pr-5 pl-3 text-right text-slate-300">{formatScore(cluster.average_behavior_deviation)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function MembersCard({ clusterId }: { clusterId: number }) {
  const url = useUrlParams();
  const navigate = useNavigate();
  const { search: locationSearch } = useLocation();
  const search = url.getString("member_search");
  const anomaliesOnly = url.params.get("anomalies") === "true";
  const sort: SortState & { by: ClusterMembersParams["sort_by"] } = {
    by: url.getChoice("member_sort", MEMBER_SORTS, "risk_score"),
    dir: url.getChoice("member_dir", ["asc", "desc"], "desc"),
  };
  const page = url.getPage("member_page");
  const query = useClusterMembers(clusterId, {
    page,
    page_size: 20,
    search,
    anomalies_only: anomaliesOnly || undefined,
    sort_by: sort.by,
    sort_dir: sort.dir,
  });

  const columns = useMemo(
    () => [
      column.accessor("user_id", {
        header: "User ID",
        meta: { sortKey: "user_id" },
        cell: (info) => <span className="font-mono text-slate-100">{info.getValue()}</span>,
      }),
      column.accessor("date", { header: "Date", meta: { sortKey: "date" }, cell: (info) => formatDay(info.getValue()) }),
      column.accessor("risk_score", {
        header: "Risk",
        meta: { sortKey: "risk_score" },
        cell: (info) => <ScoreBar value={info.getValue()} level={info.row.original.risk_level} />,
      }),
      column.accessor("risk_level", { header: "Level", cell: (info) => <RiskBadge level={info.getValue()} /> }),
      column.accessor("is_anomaly", {
        header: "Anomaly",
        cell: (info) => (info.getValue() ? <span className="text-violet-300">Yes</span> : <span className="text-slate-500">No</span>),
      }),
      column.accessor("login_count", { header: "Logons", meta: { align: "right" }, cell: (info) => formatInteger(info.getValue()) }),
      column.accessor("usb_connect_count", { header: "USB", meta: { align: "right" }, cell: (info) => formatInteger(info.getValue()) }),
      column.accessor("file_copy_count", { header: "Files", meta: { align: "right" }, cell: (info) => formatInteger(info.getValue()) }),
      column.accessor("email_count", { header: "Emails", meta: { align: "right" }, cell: (info) => formatInteger(info.getValue()) }),
    ],
    [],
  );

  return (
    <Card>
      <CardHeader
        title="Cluster members"
        description="User-days assigned to this cluster"
        action={<ExportButton dataset="daily" params={{ cluster_id: clusterId, search }} />}
      />
      <FilterBar className="mt-4">
        <SearchField
          value={search}
          onChange={(value) => url.update({ member_search: value }, { pageKey: "member_page" })}
          placeholder="User ID…"
          label="Filter members by user ID"
          className="w-40"
          uppercase
        />
        <SwitchField
          label="Anomaly days only"
          checked={anomaliesOnly}
          onChange={(checked) => url.update({ anomalies: checked ? "true" : undefined }, { pageKey: "member_page" })}
        />
      </FilterBar>
      <DataTable
        caption={`Members of cluster ${clusterId}`}
        columns={columns}
        data={query.data?.items}
        getRowId={(row) => `${row.user_id}-${row.date}`}
        sort={sort}
        onSortChange={(key) => {
          const by = key as ClusterMembersParams["sort_by"];
          const dir = sort.by === by ? (sort.dir === "asc" ? "desc" : "asc") : by === "user_id" ? "asc" : "desc";
          url.update({ member_sort: by, member_dir: dir }, { pageKey: "member_page" });
        }}
        loading={query.isPending}
        stale={query.isPlaceholderData}
        minWidth={900}
        onRowClick={(row) => navigate(withSharedParams(`/users/${row.user_id}`, locationSearch))}
        emptyTitle="No members match these filters"
      />
      <Pagination
        pagination={query.data?.pagination}
        onPageChange={(next) => url.update({ member_page: next }, { resetPage: false })}
        label="user-days"
      />
    </Card>
  );
}
