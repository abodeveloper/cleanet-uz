import { Check, ChevronRight } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { ItemPathStep } from '@/modules/orders';

/**
 * Shu buyumning yo'li: qaysi ishlar bo'ldi, hozir qaysi, yana nima qoldi.
 * Ketma-ket tugmachalar, chapdan (egasi 2026-12-21, A variant). Avvalgi
 * nuqta-chiziq kompyuterda butun kenglikka cho'zilib, to'rt so'z uchun
 * katta joy olardi va hozirgi ish ko'zga tashlanmasdi — rad etildi.
 * Ish ko'p bo'lsa keyingi qatorga o'tadi: yon tomonga aylantirish yo'q.
 */
export function ItemPathRow({ path }: { path: ItemPathStep[] | undefined }) {
  const { t } = useTranslation();
  if (!path?.length) return null;
  return (
    <ol className="flex flex-wrap items-center gap-x-1 gap-y-1.5" aria-label={t('tasks.path.title')}>
      {path.map((step, i) => {
        const done = step.state === 'done';
        const now = step.state === 'now';
        const name = step.name ?? t(`tasks.path.${step.kind}`);
        return (
          // «›» keyingi tugmacha bilan bitta <li>da: qator bo'linsa yuqori
          // qator oxirida yolg'iz qolmaydi.
          <li
            key={`${step.kind}:${step.name ?? ''}:${i}`}
            aria-current={now ? 'step' : undefined}
            className="inline-flex items-center gap-1"
          >
            {i > 0 ? <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground/60" /> : null}
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs leading-none sm:text-sm',
                done && 'border-transparent bg-muted text-muted-foreground',
                now && 'border-primary/40 bg-primary/10 font-semibold text-primary-strong',
                !done && !now && 'border-dashed border-border text-muted-foreground',
              )}
            >
              {done ? <Check aria-hidden className="size-3" strokeWidth={3} /> : null}
              {now ? t('tasks.path.nowStep', { name }) : name}
              {done ? <span className="sr-only"> — {t('tasks.path.done')}</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
