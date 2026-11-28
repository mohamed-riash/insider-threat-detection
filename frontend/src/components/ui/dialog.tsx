import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Modal built on the native <dialog>, which handles focus trapping, Escape and the top layer. */
export function Dialog({ open, onClose, title, description, children, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn(
        "glass glass-strong m-auto max-h-[min(90dvh,900px)] w-[min(960px,calc(100vw-2rem))] overflow-hidden p-0 text-slate-200",
        "backdrop:bg-slate-950/70 backdrop:backdrop-blur-sm open:animate-fade-in",
        className,
      )}
    >
      {open && (
        <div className="flex max-h-[min(90dvh,900px)] flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-slate-500/10 px-6 py-4">
            <div className="min-w-0">
              <h2 id={titleId} className="text-base font-semibold text-slate-50">
                {title}
              </h2>
              {description && <div className="mt-0.5 text-xs text-slate-400">{description}</div>}
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
              <X />
            </Button>
          </header>
          <div className="overflow-y-auto px-6 py-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}
