import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatInteger } from "@/lib/format";
import type { Pagination as PaginationInfo } from "@/types/api";

interface PaginationProps {
  pagination: PaginationInfo | undefined;
  onPageChange: (page: number) => void;
  label?: string;
}

export function Pagination({ pagination, onPageChange, label = "results" }: PaginationProps) {
  if (!pagination || pagination.total === 0) return null;
  const { page, pages, page_size: size, total } = pagination;
  const first = (page - 1) * size + 1;
  const last = Math.min(page * size, total);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-500/10 px-5 py-3 text-xs text-slate-400"
    >
      <p className="tabular">
        {formatInteger(first)}–{formatInteger(last)} of {formatInteger(total)} {label}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft aria-hidden />
        </Button>
        <span className="tabular px-1">
          Page {formatInteger(page)} of {formatInteger(pages)}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pages}
          aria-label="Next page"
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
