import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

export type Scope = 'workshop' | 'on_site' | 'both';

/** Qayerda yuviladi — uchta javob yonma-yon (shablon va tur oynasida bir xil). */
export function ScopePicker({ value, onChange, className }: { value: Scope; onChange: (v: Scope) => void; className?: string }) {
  const { t } = useTranslation();
  return (
    <div
      role="radiogroup"
      aria-label={t('servicesPage.templates.place')}
      className={cn('flex rounded-md border border-border/70 bg-card p-0.5', className)}
    >
      {(['workshop', 'on_site', 'both'] as const).map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={cn(
            'min-h-9 flex-1 rounded px-3 text-sm transition-colors',
            value === v ? 'bg-primary font-medium text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {t(`servicesPage.templates.places.${v}`)}
        </button>
      ))}
    </div>
  );
}
