import { Link } from 'react-router-dom';
import { AlertCircle, Clock, Send as TelegramGlyph } from 'lucide-react';
import { InstagramGlyph } from '@/components/common/social-icons';
import { useNow } from '@/hooks/useNow';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatCustomerSource } from '@/lib/customer-display';
import { formatTimeOfDay } from '@/lib/format-date';
import { formatPhoneOrDash } from '@/lib/phone';
import { cn, formatMoney } from '@/lib/utils';
import type { OrderRequest } from '@/modules/order-requests/types/order-request.types';
import { requestState } from '@/modules/order-requests/utils/request-state';

const K = 'orderRequests.inbox';
type T = (k: string, p?: Record<string, string | number>) => string;

/** «23 soat», «5 daqiqa», «2 kun» — jumla ichida («… dan beri»). */
function agoText(since: string, now: number, t: T) {
  const minutes = Math.max(1, Math.round((now - new Date(since).getTime()) / 60_000));
  if (minutes < 60) return t(`${K}.stateAgo.minutes`, { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t(`${K}.stateAgo.hours`, { count: hours });
  return t(`${K}.stateAgo.days`, { count: Math.floor(hours / 24) });
}

/**
 * Murojaat HOZIR qayerda turibdi — BITTA jumla (`requestState`). Rang faqat
 * kechikishda; qolgani oddiy matn.
 */
export function RequestStateLine({
  request,
  waitingSince,
  slaMinutes,
}: {
  request: OrderRequest;
  waitingSince?: string | null;
  slaMinutes?: number;
}) {
  const { t } = useTranslation();
  const { formatDate, locale } = useFormatDate();
  const now = useNow();
  const state = requestState(request, { now, waitingSince, slaMinutes });
  if (!state) return null;
  const sameDay = new Date(state.since).toDateString() === new Date(now).toDateString();
  const time = sameDay
    ? formatTimeOfDay(state.since, locale)
    : `${formatDate(state.since)} ${formatTimeOfDay(state.since, locale)}`;
  return (
    <div className="flex items-start gap-2">
      {state.late ? (
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
      ) : (
        <Clock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      )}
      <p className={cn('text-sm font-medium', state.late && 'text-destructive')}>
        {t(`${K}.state.${state.key}`, { ago: agoText(state.since, now, t), time })}
      </p>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-muted-foreground">{children}</span>;
}

/** «Kim bu?» — bosqich, oxirgi buyurtma, qarz, qayerdan bildi, baho, aloqa. */
export function RequestWhoFacts({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { orderStatus } = useLabels();
  const now = useNow();
  const p = request.profile;
  const c = request.customer;
  const phone = c.phoneNumber ? formatPhoneOrDash(c.phoneNumber) : null;
  const debtLate = p?.debtDueAt ? new Date(p.debtDueAt).getTime() < now : false;
  return (
    <section className="grid gap-1.5">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t(`${K}.who.title`)}
      </h3>
      <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-2 gap-y-1.5 text-sm">
        <Row label={t(`${K}.who.stage`)}>
          {p ? (
            <>
              {t(`customers.stageBadge.${p.stage}`)}
              {p.ordersCount > 0 ? (
                <Muted> · {t(`${K}.who.orders`, { count: p.ordersCount })}</Muted>
              ) : (
                <Muted> · {t(`${K}.who.noOrders`)}</Muted>
              )}
            </>
          ) : (
            <Muted>{t(`${K}.who.notInBase`)}</Muted>
          )}
        </Row>
        {p?.lastOrder ? (
          <Row label={t(`${K}.who.lastOrder`)}>
            <Link
              to={`/orders/${p.lastOrder.id}`}
              className="font-medium underline-offset-2 hover:underline"
            >
              № {p.lastOrder.orderNumber}
            </Link>
            <Muted>
              {' · '}
              {orderStatus[p.lastOrder.status as keyof typeof orderStatus] ?? p.lastOrder.status}
              {' · '}
              {formatDate(p.lastOrder.createdAt)}
            </Muted>
          </Row>
        ) : null}
        {p && p.debt > 0 ? (
          <Row label={t(`${K}.who.debt`)}>
            <span className={cn('font-medium', debtLate && 'text-destructive')}>
              {formatMoney(p.debt)}
            </span>
            {p.debtDueAt ? (
              <span className={cn('block text-xs', debtLate ? 'text-destructive' : 'text-muted-foreground')}>
                {t(debtLate ? `${K}.who.debtDuePassed` : `${K}.who.debtDue`, {
                  date: formatDate(p.debtDueAt),
                })}
              </span>
            ) : null}
          </Row>
        ) : null}
        {p ? (
          <Row label={t(`${K}.who.source`)}>
            {p.campaignName ? (
              t(`${K}.who.campaign`, { name: p.campaignName })
            ) : p.sourceAsked ? (
              formatCustomerSource(
                p as Parameters<typeof formatCustomerSource>[0],
                t,
              )
            ) : (
              <Muted>{t(`${K}.who.sourceNotAsked`)}</Muted>
            )}
          </Row>
        ) : null}
        {p?.rating ? (
          <Row label={t(`${K}.who.rating`)}>
            {t(`${K}.who.ratingValue`, {
              avg: String(p.rating.avg).replace('.', ','),
              count: p.rating.count,
            })}
          </Row>
        ) : null}
        <Row label={t(`${K}.fact.phone`)}>
          {phone ? (
            <span className="tabular-nums">
              {phone}
              {p?.phone2 ? <span className="block">{formatPhoneOrDash(p.phone2)}</span> : null}
            </span>
          ) : (
            <Muted>{t(`${K}.fact.none`)}</Muted>
          )}
        </Row>
        {request.instagram?.username || p?.telegramLinked ? (
          <Row label={t(`${K}.who.linked`)}>
            <span className="flex flex-wrap gap-x-2 gap-y-0.5">
              {request.instagram?.username ? (
                <span className="inline-flex items-center gap-1">
                  <InstagramGlyph className="size-3.5 text-muted-foreground" />@
                  {request.instagram.username}
                </span>
              ) : null}
              {p?.telegramLinked ? (
                <span className="inline-flex items-center gap-1">
                  <TelegramGlyph className="size-3.5 text-muted-foreground" />
                  {t(`${K}.who.telegramBot`)}
                </span>
              ) : null}
            </span>
          </Row>
        ) : null}
      </dl>
    </section>
  );
}
