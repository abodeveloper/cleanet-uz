import { Check } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { OrderRequest } from '@/modules/order-requests';
import { leadSteps } from '@/modules/order-requests/utils/lead-steps';

const B = 'orderRequests.inbox.board.col';

/**
 * Murojaat qaysi bosqichda — ish joyining tepasida JARAYON CHIZIG'I
 * (2026-11-21): nuqtalar chiziq bilan ulangan, o'tilgani belgili, hozirgisi
 * halqa bilan, oldindagisi bo'sh. Holat serverda hisoblanardi (`leadStage`),
 * lekin hech qaysi ekranda chizilmasdi — foydalanuvchi «mijoz bosqichlardan
 * o'tmaydi» degan. Bosqichni qo'lda almashtirib bo'lmaydi: u natija
 * yozilganda o'zi o'tadi.
 */
export function LeadStageSteps({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  // Birlashtirilgan murojaat — o'z bosqichi yo'q (asosiysiga havola bor).
  if (request.status === 'merged') return null;
  const steps = leadSteps(request);
  const lost = request.status !== 'pending' && request.status !== 'converted';
  return (
    <ol
      aria-label={t('orderRequests.inbox.team.mode.stages')}
      className="grid grid-cols-4 pt-0.5"
    >
      {steps.map((s, i) => {
        const reached = s.state !== 'todo';
        // Buyurtmasiz yopilgan — oxirgi nuqta kulrang (muvaffaqiyat emas).
        const muted = lost && s.key === 'closed';
        return (
          <li
            key={s.key}
            aria-current={s.state === 'now' ? 'step' : undefined}
            className="relative flex flex-col items-center gap-1.5 text-center"
          >
            {/* Oldingi nuqtadan shu nuqtagacha chiziq (nuqtalar ustida turadi). */}
            {i > 0 ? (
              <span
                aria-hidden
                className={cn(
                  'absolute left-[-50%] right-1/2 top-[9px] h-0.5',
                  reached ? 'bg-primary/50' : 'bg-border',
                )}
              />
            ) : null}
            <span
              className={cn(
                'relative z-10 flex size-5 items-center justify-center rounded-full',
                s.state === 'done' && 'bg-primary text-primary-foreground',
                s.state === 'now' &&
                  (muted
                    ? 'bg-slate-400 ring-4 ring-slate-400/20'
                    : 'bg-primary ring-4 ring-primary/20'),
                s.state === 'todo' && 'border-2 border-border bg-background',
              )}
            >
              {s.state === 'done' ? (
                <Check className="size-3" strokeWidth={3} />
              ) : s.state === 'now' ? (
                <span className="size-1.5 rounded-full bg-white" />
              ) : null}
            </span>
            <span
              className={cn(
                'px-0.5 text-[10.5px] leading-tight',
                s.state === 'now'
                  ? 'font-semibold text-foreground'
                  : s.state === 'done'
                    ? 'text-foreground/70'
                    : 'text-muted-foreground',
              )}
            >
              {t(`${B}.${s.label}`)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
