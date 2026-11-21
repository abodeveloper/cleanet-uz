import { Link } from 'react-router-dom';
import { ExternalLink, PhoneCall, PhoneIncoming, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { formatPhoneOrDash } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { useIncomingCallContext } from '@/modules/order-requests';
import {
  incomingCallActionHref,
  incomingCallVisible,
} from '@/modules/telephony-call/incoming-call';
import { useIncomingCallStore } from '@/modules/telephony-call/incoming-call-store';

const K = 'incomingCall';

/**
 * Kiruvchi qo'ng'iroq kartasi (2026-11-20, 2-bosqich) — qaysi sahifada
 * bo'lsa ham pastki o'ng burchakda: kim qo'ng'iroq qilyapti, ochiq
 * murojaati, buyurtmalari. Tugagach gaplashgan operatorga «natijani
 * yozing»; yozmasa qo'ng'iroq 15 daqiqadan keyin «Murojaatlar → Javob
 * kutmoqda» ga o'zi tushadi (`sweepAnswered`). Faqat IP telefoniya ulangan
 * korxonada — server hodisani shundagina yuboradi.
 */
export function IncomingCallCard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const event = useIncomingCallStore((s) => s.event);
  const dismiss = useIncomingCallStore((s) => s.dismiss);
  const visible =
    !!event && incomingCallVisible(event, user ? { id: user.id, role: user.role } : null);
  const { data: ctx } = useIncomingCallContext(visible ? event.callId : null);
  if (!visible || !event) return null;

  const ended = event.phase === 'ended';
  const name = ctx?.customer?.name ?? null;
  return (
    <div
      role="status"
      className={cn(
        'fixed bottom-24 right-4 z-50 w-[min(calc(100vw-2rem),22rem)] rounded-2xl border bg-background p-4 shadow-xl',
        ended ? 'border-amber-300/70 dark:border-amber-500/40' : 'border-primary/40',
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-full',
            ended
              ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
              : 'bg-primary/10 text-primary',
          )}
        >
          {event.phase === 'ringing' ? (
            <PhoneIncoming className="size-4 animate-pulse motion-reduce:animate-none" />
          ) : (
            <PhoneCall className="size-4" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground">
            {t(`${K}.phase.${event.phase}`)}
          </p>
          <p className="truncate font-semibold">
            {name ?? (ctx?.customer ? t(`${K}.unknownName`) : t(`${K}.newNumber`))}
          </p>
          <p className="text-sm tabular-nums text-muted-foreground">
            {formatPhoneOrDash(ctx?.phone)}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-7 shrink-0"
          aria-label={t('common.actions.close')}
          onClick={() => dismiss(event.callId)}
        >
          <X className="size-4" />
        </Button>
      </div>

      {ctx ? (
        <div className="mt-3 grid gap-1 text-sm">
          {ctx.openRequest ? (
            <p className="rounded-lg bg-primary/5 px-2.5 py-1.5">
              {t(`${K}.openRequest`, {
                source: t(`orderRequests.sources.${ctx.openRequest.source}`),
              })}
            </p>
          ) : null}
          {ctx.customer ? (
            <p className="text-muted-foreground">
              {ctx.ordersCount > 0 && ctx.lastOrder?.orderNumber != null
                ? t(`${K}.orders`, {
                    count: ctx.ordersCount,
                    n: ctx.lastOrder.orderNumber,
                    status: t(`orderStatus.${ctx.lastOrder.status}`),
                  })
                : t(`${K}.noOrders`)}
            </p>
          ) : null}
          {ended ? (
            <p className="text-xs text-amber-800 dark:text-amber-300">{t(`${K}.endedHint`)}</p>
          ) : null}
        </div>
      ) : null}

      {ctx ? (
        <div className="mt-3 flex gap-2">
          <Button size="sm" className="flex-1" asChild>
            <Link to={incomingCallActionHref(ctx)} onClick={() => ended && dismiss(event.callId)}>
              {ctx.openRequest ? t(`${K}.openRequestAction`) : t('orderRequests.inbox.callStart.create')}
            </Link>
          </Button>
          {ctx.customer ? (
            <Button size="sm" variant="outline" asChild>
              <Link to={`/customers/${ctx.customer.id}`}>
                <ExternalLink className="size-4" />
                {t(`${K}.card`)}
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
