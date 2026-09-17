import { Info, TriangleAlert, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

type InfoCalloutTone = 'info' | 'warning' | 'primary';

const TONE: Record<
  InfoCalloutTone,
  {
    shell: string;
    iconWrap: string;
    text: string;
    title: string;
    Icon: LucideIcon;
  }
> = {
  info: {
    shell: 'border-border bg-card shadow-[var(--shadow-card)]',
    iconWrap: 'bg-primary/10 text-primary ring-1 ring-primary/15',
    text: 'text-muted-foreground',
    title: 'text-foreground',
    Icon: Info,
  },
  warning: {
    shell: 'border-amber-500/30 bg-amber-500/10',
    iconWrap:
      'bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/25 dark:text-amber-400',
    text: 'text-amber-800 dark:text-amber-200/90',
    title: 'text-amber-950 dark:text-amber-100',
    Icon: TriangleAlert,
  },
  primary: {
    shell: 'border-primary/20 bg-primary/5',
    iconWrap: 'bg-primary/10 text-primary ring-1 ring-primary/20',
    text: 'text-muted-foreground',
    title: 'text-foreground',
    Icon: Info,
  },
};

/**
 * Sozlamalar va forma ichidagi qisqa izoh / ogohlantirish.
 * Ikonka chipli — `SectionHeader` bilan bir xil tilda.
 */
export function InfoCallout({
  tone = 'info',
  icon,
  title,
  children,
  className,
}: {
  tone?: InfoCalloutTone;
  icon?: LucideIcon;
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const v = TONE[tone];
  const Icon = icon ?? v.Icon;
  // Sarlavhasiz qisqa matn — ikonka matn bilan vertikal markazda
  // (chap chetdan chiqadi, gorizontal markazlanmaydi).
  const compact =
    !title && (typeof children === 'string' || typeof children === 'number');

  return (
    <div
      role="note"
      className={cn(
        'flex gap-3 rounded-xl border px-3.5 py-3.5',
        compact ? 'items-center' : 'items-start',
        v.shell,
        className,
      )}
    >
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-lg',
          !compact && 'mt-0.5',
          v.iconWrap,
        )}
        aria-hidden
      >
        <Icon className="size-4" strokeWidth={1.75} />
      </span>
      <div
        className={cn(
          'min-w-0 flex-1 space-y-1.5 text-xs leading-relaxed',
          compact && 'text-sm',
          v.text,
        )}
      >
        {title ? (
          <p className={cn('text-sm font-medium leading-snug', v.title)}>{title}</p>
        ) : null}
        {typeof children === 'string' || typeof children === 'number' ? (
          <p>{children}</p>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
