import type { ReactNode } from 'react';
import { ChevronUp, Pencil, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

const TILE = {
  plain: 'bg-muted text-muted-foreground',
  missing: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  bad: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  gift: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300',
} as const;

/**
 * Qisqa tasdiq oynasidagi bitta javob: nima deyilgani va qalamcha. Bosilsa
 * formaning O'SHA bo'limi shu yerda ochiladi — alohida tahrir oynasi yo'q.
 */
export function QuickOrderRow({
  icon: Icon,
  label,
  value,
  sub,
  tone = 'plain',
  open = false,
  onToggle,
  action,
  children,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: keyof typeof TILE;
  open?: boolean;
  /** Berilmasa qator faqat ko'rsatadi. */
  onToggle?: () => void;
  /** Qalamcha o'rniga (masalan, izoh yoqgichi). */
  action?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const missing = tone === 'missing';
  return (
    <div className={cn('px-4 py-3 sm:px-5', missing && 'bg-amber-50 dark:bg-amber-500/8')}>
      <div className="flex items-start gap-3">
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', TILE[tone])}>
          <Icon className="size-[18px]" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted-foreground">{label}</p>
          <p
            className={cn(
              'break-words font-semibold leading-snug',
              missing && 'text-amber-800 dark:text-amber-300',
            )}
          >
            {value}
          </p>
          {sub ? <div className="break-words text-[13px] text-muted-foreground">{sub}</div> : null}
        </div>
        {action ??
          (onToggle ? (
            missing && !open ? (
              <Button type="button" variant="outline" size="sm" onClick={onToggle}>
                {t('createOrder.quick.write')}
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="-mr-2 text-muted-foreground"
                aria-expanded={open}
                aria-label={t(open ? 'common.actions.close' : 'common.actions.edit')}
                onClick={onToggle}
              >
                {open ? <ChevronUp className="size-4" /> : <Pencil className="size-4" />}
              </Button>
            )
          ) : null)}
      </div>
      {open ? <div className="mt-3 space-y-4">{children}</div> : null}
    </div>
  );
}
