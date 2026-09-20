import { Briefcase, Layers2, Wallet, type LucideIcon } from 'lucide-react';
import { useTranslation } from '@/i18n';
import {
  payStructureLabelKey,
  type PayStructure,
} from '@/modules/payroll/pay-structure';
import { cn } from '@/lib/utils';

const STRUCTURE_VISUAL: Record<
  PayStructure,
  {
    Icon: LucideIcon;
    chip: string;
    iconWrap: string;
  }
> = {
  work_only: {
    Icon: Briefcase,
    chip:
      'bg-gradient-to-b from-amber-50 to-amber-100/80 text-amber-900 ring-1 ring-amber-300/70 dark:from-amber-950/50 dark:to-amber-950/30 dark:text-amber-100 dark:ring-amber-700/50',
    iconWrap:
      'bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
  },
  base_only: {
    Icon: Wallet,
    chip:
      'bg-gradient-to-b from-sky-50 to-sky-100/70 text-sky-950 ring-1 ring-sky-300/70 dark:from-sky-950/45 dark:to-sky-950/25 dark:text-sky-100 dark:ring-sky-700/45',
    iconWrap:
      'bg-sky-500/15 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
  },
  base_and_work: {
    Icon: Layers2,
    chip:
      'bg-gradient-to-b from-primary/12 to-primary/20 text-primary ring-1 ring-primary/30 dark:from-primary/20 dark:to-primary/10 dark:text-primary dark:ring-primary/35',
    iconWrap: 'bg-primary/20 text-primary',
  },
};

const UNSET_VISUAL = {
  Icon: Wallet as LucideIcon,
  chip:
    'bg-muted/70 text-muted-foreground ring-1 ring-border/60 dark:bg-muted/40',
  iconWrap: 'bg-muted text-muted-foreground',
};

export function PayStructureBadge({
  structure,
  className,
  size = 'md',
}: {
  structure: PayStructure | null | undefined;
  className?: string;
  /** jadval — ixcham; karta — biroz kattaroq */
  size?: 'sm' | 'md';
}) {
  const { t } = useTranslation();
  const visual =
    structure && STRUCTURE_VISUAL[structure]
      ? STRUCTURE_VISUAL[structure]
      : UNSET_VISUAL;
  const { Icon } = visual;

  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-full font-semibold tracking-[-0.01em] shadow-[0_1px_0_rgba(255,255,255,0.6)_inset] dark:shadow-[0_1px_0_rgba(255,255,255,0.06)_inset]',
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
        visual.chip,
        className,
      )}
    >
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-full',
          size === 'sm' ? 'size-4' : 'size-5',
          visual.iconWrap,
        )}
      >
        <Icon
          className={size === 'sm' ? 'size-2.5' : 'size-3'}
          strokeWidth={2.25}
        />
      </span>
      <span className="min-w-0 truncate">
        {t(payStructureLabelKey(structure))}
      </span>
    </span>
  );
}

export { STRUCTURE_VISUAL };
