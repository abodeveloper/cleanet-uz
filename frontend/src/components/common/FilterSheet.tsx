import { useId, type ReactNode } from 'react';
import { Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { MobileBottomSheet } from './MobileBottomSheet';
import { useListTotal } from './list-toolbar-context';

/** Filtr oynasidagi tanlov — ochiladigan ro'yxat emas, ko'rinib turgan tugma. */
export function FilterChoice({
  active,
  onClick,
  children,
  count,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-10 max-w-full cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-left text-sm leading-5 transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? 'border-foreground bg-foreground font-medium text-background'
          : 'border-border bg-card text-foreground active:bg-muted',
      )}
    >
      <span className="min-w-0">{children}</span>
      {count != null ? (
        <span className={cn('text-xs tabular-nums', active ? 'opacity-75' : 'text-muted-foreground')}>
          {count}
        </span>
      ) : null}
    </button>
  );
}

export function FilterSection({
  title,
  hideTitle = false,
  help,
  children,
}: {
  title: string;
  /** Oyna sarlavhasi shu nomning o'zi — ikki marta yozilmasin. */
  hideTitle?: boolean;
  /** Nom yonidagi kichik «?» (masalan holatlar lug'ati). */
  help?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section role="group" aria-labelledby={id} className="space-y-2">
      <div className={cn('flex min-h-8 items-center gap-1', hideTitle && 'sr-only')}>
        <h3 id={id} className="text-sm font-semibold">
          {title}
        </h3>
        {help}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

/** Qidiruv ostidagi tanlangan filtr: nomi va o'zini olib tashlaydigan ✕. */
export function AppliedFilter({ label, onClear }: { label: string; onClear: () => void }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex min-w-0 max-w-full items-center rounded-md border border-foreground bg-card pl-2 text-xs font-medium">
      <span className="min-w-0 truncate">{label}</span>
      <button
        type="button"
        onClick={onClear}
        aria-label={`${label}: ${t('common.dateFilter.clear')}`}
        className="flex h-9 w-7 shrink-0 cursor-pointer items-center justify-center text-muted-foreground"
      >
        <X className="size-3.5" />
      </button>
    </span>
  );
}

/**
 * Telefonda hamma filtr BITTA pastdan chiqadigan oynada (egasi, 2026-12-20):
 * ilgari filtrlar ro'yxatni pastga surar, har biri alohida ro'yxat ochar,
 * kalendar esa pastki menyu ustiga tushib kesilardi. Tanlov darhol ishlaydi —
 * pastki tugmadagi son ro'yxatning o'zidan, shuning uchun hech qachon
 * adashmaydi; tugma faqat oynani yopadi. Kompyuterda filtrlar qatorda qoladi.
 */
export function FilterSheet({
  open,
  onOpenChange,
  onClear,
  canClear,
  resultsLabel,
  total: ownTotal,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClear?: () => void;
  canClear?: boolean;
  resultsLabel?: (count: number) => string;
  total?: number;
  title?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const listTotal = useListTotal();
  const total = ownTotal ?? listTotal;
  const heading = title ?? t('common.filters.title');
  return (
    <MobileBottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={heading}
      className="max-h-[calc(100dvh-env(safe-area-inset-top,0px)-2rem)]"
      header={
        <div className="flex items-center justify-between border-b border-divider pb-1.5 pl-4 pr-2">
          <p className="text-base font-semibold" aria-hidden>
            {heading}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('common.actions.close')}
            onClick={() => onOpenChange(false)}
          >
            <X className="size-5" />
          </Button>
        </div>
      }
      footer={
        <div className="flex gap-2 px-4 pt-3">
          {onClear ? (
            <Button
              type="button"
              variant="outline"
              className="h-11"
              disabled={!canClear}
              onClick={onClear}
            >
              {t('common.dateFilter.clear')}
            </Button>
          ) : null}
          <Button
            type="button"
            className="h-11 min-w-0 flex-1"
            onClick={() => onOpenChange(false)}
          >
            {total == null ? (
              <>
                {total === undefined ? <Loader2 className="animate-spin" /> : null}
                {t('common.filters.show')}
              </>
            ) : resultsLabel ? (
              resultsLabel(total)
            ) : (
              t('common.filters.showResults', { count: total })
            )}
          </Button>
        </div>
      }
    >
      <div className="space-y-5 px-4 py-3">{children}</div>
    </MobileBottomSheet>
  );
}
