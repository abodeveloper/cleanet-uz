import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Audit jadvalidagi tafsilot qatori: ikonka + matn. */
export function AuditDetailLine({
  icon: Icon,
  children,
  muted,
  className,
}: {
  icon: LucideIcon;
  children: ReactNode;
  muted?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'flex items-start gap-1.5 text-xs leading-snug',
        muted ? 'text-muted-foreground' : 'text-foreground',
        className,
      )}
    >
      <Icon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0">{children}</span>
    </span>
  );
}

/** Tafsilot ustuni konteyneri. */
export function AuditDetailStack({
  children,
  className,
  empty,
}: {
  children?: ReactNode;
  className?: string;
  empty?: boolean;
}) {
  if (empty) {
    return <span className="text-sm text-muted-foreground">—</span>;
  }

  return (
    <div data-wide className={cn('max-w-sm space-y-1 sm:min-w-44', className)}>{children}</div>
  );
}

/** Qiymat o‘zgarishi: eski → yangi. */
export function AuditChangeValue({
  from,
  to,
}: {
  from: ReactNode;
  to: ReactNode;
}) {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1 tabular-nums">
      <span className="text-muted-foreground line-through decoration-muted-foreground/50">
        {from}
      </span>
      <span className="text-muted-foreground">→</span>
      <span className="font-medium text-foreground">{to}</span>
    </span>
  );
}
