import type { ReactNode } from "react";
import { useTable, tableFeatures, type ColumnDef, type RowData } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { EmptyState } from "@/components/state-views";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { SortDirection } from "@/types/api";

export const tableFeatureSet = tableFeatures({
  columnMeta: {} as {
    align?: "left" | "right" | "center";
    sortKey?: string;
    className?: string;
    headerClassName?: string;
  },
});

export type TableColumn<TData extends RowData> = ColumnDef<typeof tableFeatureSet, TData, any>;

export interface SortState {
  by: string;
  dir: SortDirection;
}

interface DataTableProps<TData extends RowData> {
  columns: TableColumn<TData>[];
  data: TData[] | undefined;
  getRowId: (row: TData) => string;
  caption: string;
  sort?: SortState;
  onSortChange?: (key: string) => void;
  loading?: boolean;
  stale?: boolean;
  emptyTitle?: string;
  emptyDescription?: ReactNode;
  minWidth?: number;
  onRowClick?: (row: TData) => void;
  activeRowId?: string | null;
  skeletonRows?: number;
}

const alignClass = { left: "text-left", right: "text-right", center: "text-center" };

export function DataTable<TData extends RowData>({
  columns,
  data,
  getRowId,
  caption,
  sort,
  onSortChange,
  loading,
  stale,
  emptyTitle = "No results",
  emptyDescription,
  minWidth = 640,
  onRowClick,
  activeRowId,
  skeletonRows = 8,
}: DataTableProps<TData>) {
  const table = useTable({
    features: tableFeatureSet,
    columns,
    data: data ?? [],
    getRowId: (row) => getRowId(row),
  });

  const headerGroups = table.getHeaderGroups();
  const rows = table.getRowModel().rows;

  return (
    <div className={cn("relative overflow-x-auto transition-opacity", stale && "opacity-60")} aria-busy={loading || stale}>
      <table className="w-full text-sm" style={{ minWidth }}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          {headerGroups.map((group) => (
            <tr key={group.id} className="border-b border-slate-500/10 text-xs text-slate-400">
              {group.headers.map((header) => {
                const meta = header.column.columnDef.meta;
                const sortKey = meta?.sortKey;
                const active = sortKey && sort?.by === sortKey;
                const label = header.isPlaceholder ? null : <table.FlexRender header={header} />;
                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn(
                      "px-3 py-2.5 font-medium whitespace-nowrap first:pl-5 last:pr-5",
                      alignClass[meta?.align ?? "left"],
                      meta?.headerClassName,
                    )}
                  >
                    {sortKey && onSortChange ? (
                      <button
                        type="button"
                        onClick={() => onSortChange(sortKey)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded transition-colors hover:text-slate-100",
                          active && "text-slate-100",
                          meta?.align === "right" && "flex-row-reverse",
                        )}
                      >
                        {label}
                        {active ? (
                          sort.dir === "asc" ? (
                            <ArrowUp className="size-3" aria-hidden />
                          ) : (
                            <ArrowDown className="size-3" aria-hidden />
                          )
                        ) : (
                          <ArrowUpDown className="size-3 opacity-40" aria-hidden />
                        )}
                      </button>
                    ) : (
                      label
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody className="tabular divide-y divide-slate-500/10">
          {loading && !data
            ? Array.from({ length: skeletonRows }, (_, index) => (
                <tr key={index}>
                  {columns.map((_, cell) => (
                    <td key={cell} className="px-3 py-3 first:pl-5 last:pr-5">
                      <Skeleton className="h-4 w-full max-w-28" />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => {
                const id = getRowId(row.original);
                return (
                  <tr
                    key={row.id}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    className={cn(
                      "transition-colors hover:bg-slate-700/20",
                      onRowClick && "cursor-pointer",
                      activeRowId === id && "bg-accent/7 hover:bg-accent/10",
                    )}
                  >
                    {row.getAllCells().map((cell) => {
                      const meta = cell.column.columnDef.meta;
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            "px-3 py-2.5 whitespace-nowrap text-slate-300 first:pl-5 last:pr-5",
                            alignClass[meta?.align ?? "left"],
                            meta?.className,
                          )}
                        >
                          <table.FlexRender cell={cell} />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
        </tbody>
      </table>
      {!loading && data && data.length === 0 && <EmptyState title={emptyTitle} description={emptyDescription} />}
    </div>
  );
}
