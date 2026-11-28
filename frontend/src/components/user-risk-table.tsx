import { useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { createColumnHelper } from "@tanstack/react-table";
import { History } from "lucide-react";
import { useUserList } from "@/api/queries";
import { DataTable, tableFeatureSet, type SortState } from "@/components/data-table";
import { ExportButton } from "@/components/export-button";
import { FilterBar, SearchField, SelectField, ToggleChips } from "@/components/filters";
import { withSharedParams } from "@/components/layout/navigation";
import { Pagination } from "@/components/pagination";
import { RiskBadge } from "@/components/risk-badge";
import { ScoreBar } from "@/components/score-bar";
import { Card, CardHeader } from "@/components/ui/card";
import { useUrlParams } from "@/hooks/use-url-params";
import { formatDay, formatInteger, formatScore } from "@/lib/format";
import { RISK_LEVELS } from "@/lib/risk";
import type { RiskLevel, ScoreSource, UserRiskRow, UserSort } from "@/types/api";

const USER_SORTS: UserSort[] = [
  "risk_score",
  "user_id",
  "anomaly_days",
  "high_risk_days",
  "critical_risk_days",
  "cluster_id",
  "last_assessment",
  "average_daily_risk",
  "maximum_daily_risk",
];
const CLUSTERS = ["0", "1", "2", "3", "4", "5", "6", "7"] as const;
const PAGE_SIZE = 20;

const column = createColumnHelper<typeof tableFeatureSet, UserRiskRow>();

interface UserRiskTableProps {
  title: string;
  description: string;
  defaultSort: SortState & { by: UserSort };
}

export function UserRiskTable({ title, description, defaultSort }: UserRiskTableProps) {
  const url = useUrlParams();
  const navigate = useNavigate();
  const { search: locationSearch } = useLocation();

  const riskLevels = url.getList("risk_level", RISK_LEVELS);
  const search = url.getString("search");
  const scoreSource = url.getChoice<ScoreSource | "">("score_source", ["recent", "historical"], "");
  const cluster = url.getChoice<(typeof CLUSTERS)[number] | "">("cluster_id", CLUSTERS, "");
  const sort: SortState & { by: UserSort } = {
    by: url.getChoice("sort_by", USER_SORTS, defaultSort.by),
    dir: url.getChoice("sort_dir", ["asc", "desc"], defaultSort.dir),
  };
  const page = url.getPage();

  const filters = {
    risk_level: riskLevels.length ? riskLevels : undefined,
    search,
    score_source: scoreSource || undefined,
    cluster_id: cluster === "" ? undefined : Number(cluster),
  };
  const query = useUserList({ page, page_size: PAGE_SIZE, sort_by: sort.by, sort_dir: sort.dir, ...filters });

  const columns = useMemo(
    () => [
      column.accessor("user_id", {
        header: "User ID",
        meta: { sortKey: "user_id" },
        cell: (info) => (
          <span className="inline-flex items-center gap-2">
            <Link
              to={withSharedParams(`/users/${info.getValue()}`, locationSearch)}
              onClick={(event) => event.stopPropagation()}
              className="font-mono text-slate-100 hover:text-cyan-300"
            >
              {info.getValue()}
            </Link>
            {info.row.original.score_source === "historical" && (
              <span title="No activity in the last 30 days, so this is the historical score" className="text-slate-500">
                <History className="size-3.5" aria-label="Historical score" />
              </span>
            )}
          </span>
        ),
      }),
      column.accessor("risk_score", {
        header: "Risk score",
        meta: { sortKey: "risk_score" },
        cell: (info) => <ScoreBar value={info.getValue()} level={info.row.original.risk_level} />,
      }),
      column.accessor("risk_level", {
        header: "Risk level",
        cell: (info) => <RiskBadge level={info.getValue()} />,
      }),
      column.accessor("anomaly_days", {
        header: "Anomaly days",
        meta: { sortKey: "anomaly_days", align: "right" },
        cell: (info) => formatInteger(info.getValue()),
      }),
      column.accessor("high_risk_days", {
        header: "High risk days",
        meta: { sortKey: "high_risk_days", align: "right" },
        cell: (info) => formatInteger(info.getValue()),
      }),
      column.accessor("critical_risk_days", {
        header: "Critical days",
        meta: { sortKey: "critical_risk_days", align: "right" },
        cell: (info) => formatInteger(info.getValue()),
      }),
      column.accessor("average_daily_risk", {
        header: "Avg daily",
        meta: { sortKey: "average_daily_risk", align: "right" },
        cell: (info) => formatScore(info.getValue()),
      }),
      column.accessor("cluster_id", {
        header: "Cluster",
        meta: { sortKey: "cluster_id", align: "right" },
        cell: (info) => info.getValue(),
      }),
      column.accessor("last_assessment", {
        header: "Last assessment",
        meta: { sortKey: "last_assessment", align: "right", className: "text-slate-400" },
        cell: (info) => formatDay(info.getValue()),
      }),
    ],
    [locationSearch],
  );

  function changeSort(key: string) {
    const by = key as UserSort;
    const dir = sort.by === by ? (sort.dir === "asc" ? "desc" : "asc") : by === "user_id" ? "asc" : "desc";
    url.update({ sort_by: by, sort_dir: dir });
  }

  return (
    <Card>
      <CardHeader
        title={title}
        description={description}
        action={<ExportButton dataset="users" params={{ ...filters, cluster_id: filters.cluster_id }} />}
      />
      <FilterBar className="mt-4">
        <SearchField
          value={search}
          onChange={(value) => url.update({ search: value })}
          placeholder="User ID…"
          label="Filter by user ID"
          className="w-40"
          uppercase
        />
        <ToggleChips<RiskLevel>
          label="Level"
          options={RISK_LEVELS.map((level) => ({ value: level, label: level }))}
          selected={riskLevels}
          onChange={(selected) => url.update({ risk_level: selected })}
        />
        <SelectField<ScoreSource>
          label="Score"
          value={scoreSource}
          onChange={(value) => url.update({ score_source: value })}
          placeholder="Any source"
          options={[
            { value: "recent", label: "Recent (last 30 days)" },
            { value: "historical", label: "Historical only" },
          ]}
        />
        <SelectField<(typeof CLUSTERS)[number]>
          label="Cluster"
          value={cluster}
          onChange={(value) => url.update({ cluster_id: value })}
          placeholder="All"
          options={CLUSTERS.map((id) => ({ value: id, label: `Cluster ${id}` }))}
        />
      </FilterBar>
      <DataTable
        caption={title}
        columns={columns}
        data={query.data?.items}
        getRowId={(row) => row.user_id}
        sort={sort}
        onSortChange={changeSort}
        loading={query.isPending}
        stale={query.isPlaceholderData}
        minWidth={980}
        onRowClick={(row) => navigate(withSharedParams(`/users/${row.user_id}`, locationSearch))}
        emptyTitle="No users match these filters"
        emptyDescription="Try removing a filter or widening the search."
      />
      {query.isError && !query.data && (
        <p role="alert" className="px-5 py-4 text-sm text-red-300">
          Couldn't load users. <button className="underline" onClick={() => void query.refetch()}>Try again</button>
        </p>
      )}
      <Pagination pagination={query.data?.pagination} onPageChange={(next) => url.update({ page: next }, { resetPage: false })} label="users" />
    </Card>
  );
}
