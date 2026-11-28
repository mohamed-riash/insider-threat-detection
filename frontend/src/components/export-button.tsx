import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { exportUrl, type QueryParams } from "@/lib/api-client";
import type { ExportDataset } from "@/types/api";

interface ExportButtonProps {
  dataset: ExportDataset;
  params?: QueryParams;
  label?: string;
}

export function ExportButton({ dataset, params = {}, label = "Export CSV" }: ExportButtonProps) {
  return (
    <Button variant="outline" size="sm" asChild>
      <a href={exportUrl({ ...params, dataset })} download>
        <Download aria-hidden />
        {label}
      </a>
    </Button>
  );
}
