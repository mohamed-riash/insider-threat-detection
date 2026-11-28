import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("panel flex flex-col", className)} {...props} />;
}

interface CardHeaderProps {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function CardHeader({ title, description, action, className }: CardHeaderProps) {
  return (
    <header className={cn("flex flex-wrap items-start justify-between gap-3 px-5 pt-5", className)}>
      <div className="min-w-0">
        <h2 className="font-display text-[22px] leading-tight text-ink-50">{title}</h2>
        {description && <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-400">{description}</p>}
      </div>
      {action}
    </header>
  );
}

export function CardContent({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex-1 px-5 pt-4 pb-5", className)} {...props} />;
}
