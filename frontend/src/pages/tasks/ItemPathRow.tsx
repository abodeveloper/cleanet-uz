import { Check } from 'lucide-react';
import { useCenterCurrent } from '@/hooks/useCenterCurrent';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { ItemPathStep } from '@/modules/orders';

/**
 * Shu buyumning yo'li: qaysi ishlar bo'ldi, hozir qaysi, yana nima qoldi.
 * Maket `2026-12-20-sex-3`. Buyurtma sahifasidagi qator to'g'ri kelmadi: u
 * buyurtma holatlarining belgilangan ro'yxati va telefonda o'n qatorga cho'ziladi.
 */
export function ItemPathRow({ path }: { path: ItemPathStep[] | undefined }) {
  const { t } = useTranslation();
  const row = useCenterCurrent<HTMLOListElement>(path?.map((s) => s.state).join() ?? '');
  if (!path?.length) return null;
  return (
    <ol ref={row} className="flex overflow-x-auto py-1" aria-label={t('tasks.path.title')}>
      {path.map((step, i) => {
        const done = step.state === 'done';
        const now = step.state === 'now';
        // Chiziq keyingi nuqtagacha: shu ish tugagan bo'lsa yashil.
        const line = 'absolute top-[9px] h-0.5';
        return (
          <li
            key={`${step.kind}:${step.name ?? ''}:${i}`}
            aria-current={now ? 'step' : undefined}
            className="relative flex min-w-[3.4rem] flex-1 flex-col items-center gap-1.5"
          >
            {i > 0 ? (
              <span aria-hidden className={cn(line, 'right-1/2 left-0', path[i - 1]!.state === 'done' ? 'bg-primary' : 'bg-border')} />
            ) : null}
            {i < path.length - 1 ? (
              <span aria-hidden className={cn(line, 'right-0 left-1/2', done ? 'bg-primary' : 'bg-border')} />
            ) : null}
            <span
              aria-hidden
              className={cn(
                'relative flex size-5 shrink-0 items-center justify-center rounded-full bg-card',
                done && 'bg-primary text-primary-foreground',
                now && 'border-[6px] border-primary',
                !done && !now && 'border-2 border-border',
              )}
            >
              {done ? <Check className="size-3" strokeWidth={3} /> : null}
            </span>
            <span
              className={cn(
                'line-clamp-2 w-full text-center text-[11px] leading-tight tracking-tight break-words sm:text-xs sm:tracking-normal',
                done ? 'text-success' : now ? 'font-semibold text-foreground' : 'text-muted-foreground',
              )}
            >
              {step.name ?? t(`tasks.path.${step.kind}`)}
              {done ? <span className="sr-only"> — {t('tasks.path.done')}</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
