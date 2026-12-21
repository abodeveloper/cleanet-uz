import { cn } from '@/lib/utils';

/**
 * Joy sxemasi sozlamalari — umumiy panel qobig‘i.
 * Ombor joylari (`WarehousePlaces`) va Sozlamalardagi panellar bir xil uslubda.
 */
export function SlotSettingsPanel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border/60 bg-muted/20",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SlotSettingsPanelHead({
  title,
  hint,
  trailing,
}: {
  title: string;
  hint?: string;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border/50 px-4 py-3.5 dark:border-white/10">
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-medium leading-snug tracking-tight">{title}</p>
        {hint ? (
          <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
        ) : null}
      </div>
      {trailing ? <div className="shrink-0 pt-0.5">{trailing}</div> : null}
    </div>
  );
}

export function SlotCodeChip({
  code,
  active,
  onClick,
  interactive,
}: {
  code: string;
  active?: boolean;
  onClick?: () => void;
  interactive?: boolean;
}) {
  const className = cn(
    "inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-2.5 text-xs font-semibold tabular-nums tracking-wide shadow-sm transition-colors",
    active
      ? "border-amber-500/50 bg-amber-500/20 text-amber-900 ring-1 ring-amber-500/25 dark:text-amber-200"
      : "border-border bg-card text-foreground dark:border-white/18 dark:bg-background",
    interactive &&
      !active &&
      "hover:border-primary/40 hover:bg-primary/5 hover:text-foreground",
    interactive && active && "hover:bg-amber-500/30",
  );

  if (interactive && onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={className}
      >
        {code}
      </button>
    );
  }

  return <span className={className}>{code}</span>;
}
