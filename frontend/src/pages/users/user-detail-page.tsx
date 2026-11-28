import { useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { createColumnHelper } from "@tanstack/react-table";
import { Activity, ArrowLeft, CalendarDays, Gauge, History, OctagonAlert, TrendingUp, TriangleAlert } from "lucide-react";
import { useUserProfile, useUserTimeline } from "@/api/queries";
import { DataTable, tableFeatureSet, type SortState } from "@/components/data-table";
import { ExportButton } from "@/components/export-button";
import { FilterBar, SwitchField, ToggleChips } from "@/components/filters";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { withSharedParams } from "@/components/layout/navigation";
import { LevelBreakdown } from "@/components/level-breakdown";
import { Page, PageSkeleton } from "@/components/page-shell";
import { Pagination } from "@/components/pagination";
import { PeriodToolbar } from "@/components/period-toolbar";
import { RiskBadge } from "@/components/risk-badge";
import { ScoreBar } from "@/components/score-bar";
import { EmptyState, ErrorState } from "@/components/state-views";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useDateRange } from "@/hooks/use-date-range";
import { describeApiError, isNotFound } from "@/lib/api-client";
import { formatDay, formatInteger, formatScore } from "@/lib/format";
import { RISK_LEVELS } from "@/lib/risk";
import type { RiskLevel, UserDay, UserProfile } from "@/types/api";
import { EvidenceDialog } from "./evidence-dialog";
import { BehaviorComparisonCard, ComponentContributionCard, HistoricalVsRecentCard } from "./user-insights";
import { UserRiskTimeline } from "./user-risk-timeline";

const PAGE_SIZE = 15;
const column = createColumnHelper<typeof tableFeatureSet, UserDay>();

export function UserDetailPage() {
  const { userId: rawId = "" } = useParams();
  const userId = rawId.toUpperCase();
  const { search } = useLocation();
  const { range } = useDateRange();
  const profile = useUserProfile(userId);
  const timeline = useUserTimeline(userId, range);
  const [evidenceDate, setEvidenceDate] = useState<string | null>(null);

  if (profile.isError) {
    return (
      <Page>
        {isNotFound(profile.error) || (profile.error && describeApiError(profile.error).includes("three letters")) ? (
          <div className="glass">
            <EmptyState
              title={`No user called ${userId}`}
              description="Check the ID, or pick a user from the list."
              action={
                <Button variant="outline" size="sm" asChild className="mt-2">
                  <Link to={withSharedParams("/users", search)}>Browse users</Link>
                </Button>
              }
              className="py-16"
            />
          </div>
        ) : (
          <ErrorState message={describeApiError(profile.error)} onRetry={() => void profile.refetch()} retrying={profile.isFetching} />
        )}
      </Page>
    );
  }

  return (
    <Page>
      <Link
        to={withSharedParams("/users", search)}
        className="inline-flex w-fit items-center gap-1.5 text-xs text-slate-400 hover:text-slate-100"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        All users
      </Link>

      {!profile.data ? (
        <PageSkeleton kpis={6} />
      ) : (
        <>
          <UserHeader profile={profile.data} />
          <KpiGrid label="User indicators" columns={6}>
            <KpiCard label="Average risk" value={formatScore(profile.data.kpis.average_risk)} icon={Gauge} hint="Mean daily score" />
            <KpiCard label="Maximum risk" value={formatScore(profile.data.kpis.maximum_risk)} icon={TrendingUp} hint="Highest daily score" />
            <KpiCard
              label="Recent risk"
              value={formatScore(profile.data.kpis.recent_risk)}
              icon={History}
              hint={profile.data.kpis.recent_risk === null ? "No activity in the last 30 days" : "User score, last 30 days"}
            />
            <KpiCard
              label="Anomaly days"
              value={formatInteger(profile.data.kpis.anomaly_days)}
              icon={Activity}
              tone="anomaly"
              hint={`of ${formatInteger(profile.data.observed_days)} observed days`}
            />
            <KpiCard label="High risk days" value={formatInteger(profile.data.kpis.high_risk_days)} icon={TriangleAlert} tone="high" hint="Daily score 50–75" />
            <KpiCard
              label="Critical days"
              value={formatInteger(profile.data.kpis.critical_risk_days)}
              icon={OctagonAlert}
              tone="critical"
              hint="Daily score ≥ 75"
            />
          </KpiGrid>
        </>
      )}

      <PeriodToolbar
        period={undefined}
        fetching={timeline.isFetching}
        onRefresh={() => {
          void timeline.refetch();
          void profile.refetch();
        }}
        note="The date range filters the timeline and the investigation table. The cards above describe the user's full history."
      />

      {timeline.isError && !timeline.data ? (
        <ErrorState message={describeApiError(timeline.error)} onRetry={() => void timeline.refetch()} retrying={timeline.isFetching} />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="min-w-0 xl:col-span-2">
            {timeline.data ? (
              <UserRiskTimeline days={timeline.data.items} onSelectDay={setEvidenceDate} />
            ) : (
              <Card className="h-95" />
            )}
          </div>
          {profile.data ? <HistoricalVsRecentCard profile={profile.data} /> : <Card className="h-95" />}
        </div>
      )}

      {profile.data && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="min-w-0 xl:col-span-2">
            <BehaviorComparisonCard profile={profile.data} />
          </div>
          <div className="flex flex-col gap-6">
            <ComponentContributionCard profile={profile.data} />
            <Card>
              <CardHeader title="Days by risk level" description="Across this user's full history" />
              <CardContent>
                <LevelBreakdown items={profile.data.level_distribution} unit="days" />
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <InvestigationTable
        userId={userId}
        days={timeline.data?.items}
        loading={timeline.isPending}
        stale={timeline.isPlaceholderData}
        onView={setEvidenceDate}
        exportParams={{ search: userId, ...range }}
      />

      <EvidenceDialog userId={userId} date={evidenceDate} onClose={() => setEvidenceDate(null)} />
    </Page>
  );
}

function UserHeader({ profile }: { profile: UserProfile }) {
  return (
    <Card className="flex-row flex-wrap items-center gap-x-8 gap-y-4 p-5">
      <div>
        <p className="text-xs text-slate-500">User</p>
        <h2 className="font-mono text-2xl font-semibold text-slate-50">{profile.user_id}</h2>
      </div>
      <div>
        <p className="text-xs text-slate-500">Overall risk score</p>
        <p className="tabular text-2xl font-semibold text-slate-50">{formatScore(profile.risk_score)}</p>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-xs text-slate-500">Current level</p>
        <RiskBadge level={profile.risk_level} className="w-fit text-sm" />
      </div>
      <dl className="tabular grid grid-cols-2 gap-x-8 gap-y-1 text-sm sm:grid-cols-4">
        <Meta label="Cluster" value={`Cluster ${profile.cluster_id}`} />
        <Meta label="Score source" value={profile.score_source === "recent" ? "Recent 30 days" : "Historical"} />
        <Meta label="First seen" value={formatDay(profile.first_seen)} />
        <Meta label="Last assessment" value={formatDay(profile.last_assessment)} />
      </dl>
      <p className="tabular text-xs text-slate-500 lg:ml-auto">
        <CalendarDays className="mr-1 inline size-3.5 -translate-y-px" aria-hidden />
        {formatInteger(profile.observed_days)} observed days
      </p>
    </Card>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-slate-200">{value}</dd>
    </div>
  );
}

interface InvestigationTableProps {
  userId: string;
  days: UserDay[] | undefined;
  loading: boolean;
  stale: boolean;
  onView: (date: string) => void;
  exportParams: Record<string, string | undefined>;
}

function InvestigationTable({ userId, days, loading, stale, onView, exportParams }: InvestigationTableProps) {
  const [levels, setLevels] = useState<RiskLevel[]>([]);
  const [anomaliesOnly, setAnomaliesOnly] = useState(false);
  const [sort, setSort] = useState<SortState>({ by: "date", dir: "desc" });
  const [page, setPage] = useState(1);

  const rows = useMemo(() => {
    if (!days) return undefined;
    const filtered = days.filter(
      (day) => (!levels.length || levels.includes(day.risk_level)) && (!anomaliesOnly || day.is_anomaly),
    );
    const factor = sort.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) =>
      sort.by === "risk_score" ? (a.risk_score - b.risk_score) * factor : a.date.localeCompare(b.date) * factor,
    );
  }, [days, levels, anomaliesOnly, sort]);

  const pages = rows ? Math.max(1, Math.ceil(rows.length / PAGE_SIZE)) : 1;
  const current = Math.min(page, pages);
  const pageRows = rows?.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const columns = useMemo(
    () => [
      column.accessor("date", {
        header: "Date",
        meta: { sortKey: "date" },
        cell: (info) => <span className="text-slate-200">{formatDay(info.getValue())}</span>,
      }),
      column.accessor("risk_score", {
        header: "Risk",
        meta: { sortKey: "risk_score" },
        cell: (info) => <ScoreBar value={info.getValue()} level={info.row.original.risk_level} />,
      }),
      column.accessor("risk_level", { header: "Level", cell: (info) => <RiskBadge level={info.getValue()} /> }),
      column.accessor("is_anomaly", {
        header: "Anomaly",
        cell: (info) =>
          info.getValue() ? (
            <span className="inline-flex items-center gap-1 text-violet-300">
              <Activity className="size-3.5" aria-hidden />
              Yes
            </span>
          ) : (
            <span className="text-slate-500">No</span>
          ),
      }),
      column.accessor("cluster_id", { header: "Cluster", meta: { align: "right" }, cell: (info) => info.getValue() }),
      column.accessor("top_pattern", {
        header: "Pattern",
        meta: { className: "max-w-72 truncate text-slate-400" },
        cell: (info) => <span title={info.getValue() ?? undefined}>{info.getValue() ?? "—"}</span>,
      }),
      column.display({
        id: "evidence",
        header: "Evidence",
        meta: { align: "right" },
        cell: (info) => (
          <Button variant="outline" size="sm" onClick={() => onView(info.row.original.date)} aria-label={`View evidence for ${formatDay(info.row.original.date)}`}>
            View
          </Button>
        ),
      }),
    ],
    [onView],
  );

  return (
    <Card>
      <CardHeader
        title="Investigation"
        description={rows ? `${formatInteger(rows.length)} days match the filters` : "Day-by-day records for this user"}
        action={<ExportButton dataset="daily" params={exportParams} />}
      />
      <FilterBar className="mt-4">
        <ToggleChips<RiskLevel>
          label="Level"
          options={RISK_LEVELS.map((level) => ({ value: level, label: level }))}
          selected={levels}
          onChange={(selected) => {
            setLevels(selected);
            setPage(1);
          }}
        />
        <SwitchField
          label="Anomaly days only"
          checked={anomaliesOnly}
          onChange={(checked) => {
            setAnomaliesOnly(checked);
            setPage(1);
          }}
        />
      </FilterBar>
      <DataTable
        caption={`Daily records for ${userId}`}
        columns={columns}
        data={pageRows}
        getRowId={(row) => row.date}
        sort={sort}
        onSortChange={(key) => {
          setSort((currentSort) => ({
            by: key,
            dir: currentSort.by === key ? (currentSort.dir === "asc" ? "desc" : "asc") : "desc",
          }));
          setPage(1);
        }}
        loading={loading}
        stale={stale}
        minWidth={860}
        emptyTitle="No days match these filters"
      />
      <Pagination
        pagination={rows ? { page: current, page_size: PAGE_SIZE, total: rows.length, pages } : undefined}
        onPageChange={setPage}
        label="days"
      />
    </Card>
  );
}
