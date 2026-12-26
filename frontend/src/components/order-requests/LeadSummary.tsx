import { useState } from 'react';
import { ChevronDown, Sparkles } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { OrderRequestBrief } from '@/modules/order-requests/types/order-request.types';

const K = 'orderRequests.inbox.brief';

/**
 * Uzun suhbatning qisqacha mazmuni (egasi, 2026-12-26): mijoz nima so'radi,
 * nima kelishildi, nima aniqlanmagan. Telefonda bir qator, bosilsa ochiladi:
 * yozishmaning o'ziga joy qolsin.
 */
export function LeadSummary({
  summary,
  reading,
}: {
  summary: OrderRequestBrief['summary'];
  /** AI hozir o'qiyapti — eski mazmun joyida turadi. */
  reading: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!summary) return null;
  const rows = (['wants', 'agreed', 'open'] as const).flatMap((key) =>
    summary[key] ? [{ key, text: summary[key] }] : [],
  );
  if (!rows.length) return null;
  return (
    <section
      aria-label={t(`${K}.title`)}
      className="border-b border-border/60 bg-card text-sm"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-start gap-2 px-3 py-2 text-left sm:pointer-events-none sm:px-4"
        tabIndex={rows.length > 1 ? undefined : -1}
      >
        <Sparkles
          className={cn('mt-0.5 size-4 shrink-0 text-primary', reading && 'animate-pulse')}
        />
        <dl className="grid min-w-0 flex-1 gap-1">
          {rows.map((r, i) => (
            <div
              key={r.key}
              className={cn(
                'min-w-0',
                i > 0 && !open && 'max-sm:hidden',
                !open && 'max-sm:truncate',
              )}
            >
              <dt className="inline font-medium">{t(`${K}.${r.key}`)}: </dt>
              <dd className="inline text-muted-foreground">{r.text}</dd>
            </div>
          ))}
        </dl>
        {rows.length > 1 ? (
          <ChevronDown
            aria-hidden
            className={cn(
              'mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform sm:hidden',
              open && 'rotate-180',
            )}
          />
        ) : null}
      </button>
    </section>
  );
}
