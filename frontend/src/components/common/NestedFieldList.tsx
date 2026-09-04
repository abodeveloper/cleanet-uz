import type { ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function NestedFieldList({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "min-w-0 space-y-3 rounded-xl border border-border/90 bg-muted/50 p-3.5 dark:bg-muted/30",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function NestedFieldListHeader({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="space-y-1 border-b border-border/60 pb-3">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {description && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
    </div>
  );
}

export function NestedFieldItems({ children }: { children: ReactNode }) {
  return <div className="space-y-3">{children}</div>;
}

export function NestedFieldItem({
  index,
  children,
  onRemove,
  canRemove,
  removeLabel,
}: {
  index: number;
  children: ReactNode;
  onRemove?: () => void;
  canRemove?: boolean;
  removeLabel?: string;
}) {
  return (
    <div
      className={cn(
        "min-w-0 overflow-hidden rounded-lg border border-border/90 bg-card",
        "shadow-[var(--shadow-card)] ring-1 ring-black/[0.04] dark:ring-white/[0.07]",
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-muted/35 px-3 py-2">
        <span className="inline-flex size-7 items-center justify-center rounded-full bg-primary/12 text-xs font-bold text-primary ring-1 ring-inset ring-primary/25">
          {index + 1}
        </span>
        {onRemove && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onClick={onRemove}
            disabled={!canRemove}
            aria-label={removeLabel}
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </div>
      <div className="p-3.5">{children}</div>
    </div>
  );
}

export function NestedFieldSubsection({
  hint,
  children,
}: {
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="mt-3 rounded-md border border-dashed border-primary/25 bg-primary/[0.05] p-3 dark:bg-primary/[0.08]">
      {hint && (
        <p className="mb-2.5 text-xs font-medium text-muted-foreground">
          {hint}
        </p>
      )}
      {children}
    </div>
  );
}

export function NestedFieldAddButton({
  children,
  onClick,
  disabled,
  className,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      className={cn(
        "w-full gap-2 border-2 border-dashed border-border/80 bg-card/80 hover:border-primary/40 hover:bg-primary/[0.06]",
        className,
      )}
      onClick={onClick}
      disabled={disabled}
    >
      <Plus className="size-4" />
      {children}
    </Button>
  );
}

export function NestedFieldSummary({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-md bg-muted/50 px-3 py-2 text-center text-xs font-medium text-muted-foreground">
      {children}
    </p>
  );
}
