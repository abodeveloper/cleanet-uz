import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { OverviewAlert } from '@/modules/companies';

export type AttentionItem = {
  key: string;
  severity: OverviewAlert['severity'];
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
};

const DOT: Record<OverviewAlert['severity'], string> = {
  critical: 'bg-red-500/10 text-red-600 dark:text-red-400',
  warning: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  info: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
};

/**
 * «Diqqat» — super admin hozir nimaga e'tibor berishi kerak. Faqat muammo
 * bo'lsa chiqadi va har qatorda tuzatish yo'li turadi. Ilgari ogohlantirishlar
 * faqat «Holat» tabida, yuz bilan kirish esa sahifa tepasida alohida edi —
 * boshqa tabda turgan odam ularni ko'rmasdi.
 */
export function CompanyAttention({ items }: { items: AttentionItem[] }) {
  const { t } = useTranslation();
  if (items.length === 0) return null;
  const worst = items.some((i) => i.severity === 'critical') ? 'critical' : 'warning';
  return (
    <section
      className={cn(
        'overflow-hidden rounded-2xl bg-card ring-1',
        worst === 'critical' ? 'ring-red-500/30' : 'ring-amber-500/35',
      )}
    >
      <p className="px-4 pt-3.5 text-sm font-semibold sm:px-5">
        {t('companies.detail.attention.title', { count: items.length })}
      </p>
      <ul className="mt-2 divide-y divide-border/60">
        {items.map((item) => (
          <li key={item.key} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <span
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-lg',
                DOT[item.severity],
              )}
            >
              <item.icon className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium leading-snug">{item.title}</p>
              {item.description ? (
                <p className="text-[13px] text-muted-foreground">{item.description}</p>
              ) : null}
            </div>
            {item.action ? (
              <Button size="sm" variant="outline" className="shrink-0" onClick={item.action.onClick}>
                {item.action.label}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
