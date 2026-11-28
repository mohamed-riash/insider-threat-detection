import type { ReactNode } from "react";
import { CircleAlert, Inbox, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}

export function ErrorState({ message, onRetry, retrying, className }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn("panel flex flex-col items-center gap-3 px-6 py-12 text-center", className)}
    >
      <span className="grid size-11 place-items-center rounded-full bg-risk-critical/10 text-elevated">
        <CircleAlert className="size-5" aria-hidden />
      </span>
      <div>
        <p className="font-medium text-ink-100">Couldn't load this data</p>
        <p className="mt-1 max-w-md text-sm text-ink-400">{message}</p>
      </div>
      {onRetry && (
        <Button variant="outline" onClick={onRetry} disabled={retrying}>
          <RefreshCw className={cn(retrying && "animate-spin")} aria-hidden />
          Try again
        </Button>
      )}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-6 py-10 text-center", className)}>
      <Inbox className="size-6 text-ink-500" aria-hidden />
      <p className="text-sm font-medium text-ink-200">{title}</p>
      {description && <p className="max-w-sm text-xs text-ink-400">{description}</p>}
      {action}
    </div>
  );
}
