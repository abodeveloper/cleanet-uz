import { addressText } from '@/modules/customers/address-details';
import { lowerFirst, upperFirst } from '@/modules/text/join-text';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAttachOrderRequestPhone } from '@/modules/order-requests';
import {
  AlertCircle,
  CalendarClock,
  ChevronRight,
  Clock,
  Coins,
  Gift,
  Link2,
  MapPin,
  Megaphone,
  MessageSquareText,
  PackageCheck,
  Phone,
  Send as TelegramGlyph,
  Sparkles,
  Star,
  TicketPercent,
  Truck,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { perkGiftValue } from '@/modules/customers/utils/perks';
import { RequestPromo } from '@/components/order-requests/RequestPromo';
import { areaKmText } from '@/modules/customers/service-area';
import { businessDayKey } from '@/lib/format-date';
import {
  requestItemText,
  requestServiceName,
  requestSourceLabel,
  whoLine,
} from '@/modules/order-requests/utils/request-text';
import { InstagramGlyph } from '@/components/common/social-icons';
import { useNow } from '@/hooks/useNow';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatCustomerSource } from '@/lib/customer-display';
import { formatTimeOfDay } from '@/lib/format-date';
import { formatPhoneOrDash, toTelHref } from '@/lib/phone';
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
  replyBy,
}: {
  request: OrderRequest;
  waitingSince?: string | null;
  /** Javob muddati tugaydigan payt. */
  replyBy?: string | null;
}) {
  const { t } = useTranslation();
  const { formatDate, locale } = useFormatDate();
  const now = useNow();
  const state = requestState(request, { now, waitingSince, replyBy });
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

/**
 * O'ng ustun bo'limi (egasi tasdiqlagan maket, 2026-12-25): telefonda karta,
 * kompyuterda — ustun bo'ylab, bo'limlar orasida kulrang yo'l.
 */
export function FactCard({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border/60 bg-card px-4 py-3 xl:rounded-none xl:border-0 xl:border-b-8 xl:border-muted">
      <div className="flex min-h-8 items-center gap-2">
        <h3 className="min-w-0 flex-1 text-[15px] font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Bitta fakt: belgi, ustida nomi, ostida qiymati. */
export function FactRow({
  icon: Icon,
  label,
  tone,
  children,
}: {
  icon: LucideIcon;
  label?: string;
  tone?: 'late' | 'bonus' | 'gift' | 'order';
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 border-t border-border/60 py-2.5 first:border-t-0">
      <span
        className={cn(
          'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg',
          tone === 'late'
            ? 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300'
            : tone === 'bonus'
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
              : tone === 'gift'
                ? 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300'
                : tone === 'order'
                  ? 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                  : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1 self-center">
        {label ? <p className="text-xs text-muted-foreground">{label}</p> : null}
        <div className="break-words text-sm">{children}</div>
      </div>
    </div>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-muted-foreground">{children}</span>;
}

const ORDER_CLOSED = ['completed', 'cancelled', 'lost'];

/** Odam haqida operator suhbat paytida ayta olishi kerak bo'lgan narsalar. */
export function RequestWhoFacts({
  request,
  canWork,
}: {
  request: OrderRequest;
  canWork: boolean;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { orderStatus } = useLabels();
  const now = useNow();
  const p = request.profile;
  const c = request.customer;
  const debtLate = p?.debtDueAt ? new Date(p.debtDueAt).getTime() < now : false;
  const last = p?.lastOrder ?? null;
  const running = last && !ORDER_CLOSED.includes(last.status) ? last : null;
  const orderLink = (o: { id: string; orderNumber: number }) => (
    <Link
      to={`/orders/${o.id}`}
      className="font-semibold underline-offset-2 hover:underline"
    >
      №{' '}
      {o.orderNumber}
    </Link>
  );
  return (
    <FactCard
      title={whoLine(request, t)}
      action={
        c.id ? (
          <Link
            to={`/customers/${c.id}`}
            className="-my-1.5 inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-emerald-800 hover:underline dark:text-emerald-300"
          >
            {t(`${K}.who.page`)}
            <ChevronRight className="size-4" />
          </Link>
        ) : null
      }
    >
      <div>
        {/* Bonus va sovg'a — suhbat paytida ko'z oldida (egasi, 2026-12-25). */}
        {p?.perks && p.perks.bonus > 0 ? (
          <FactRow icon={Coins} label={t('customers.perks.bonusLabel')} tone="bonus">
            <span className="text-base font-semibold tabular-nums">
              {formatMoney(p.perks.bonus)}
            </span>
            {p.perks.bonusExpiry ? (
              <span className="block text-xs text-amber-700 dark:text-amber-400">
                {upperFirst(
                  t('customers.perks.burns', {
                    amount:
                      p.perks.bonusExpiry.amount < p.perks.bonus
                        ? `${formatMoney(p.perks.bonusExpiry.amount)} `
                        : '',
                    date: formatDate(p.perks.bonusExpiry.at),
                  }),
                )}
              </span>
            ) : null}
          </FactRow>
        ) : null}
        {p?.perks?.gifts.map((g) => (
          <FactRow key={g.id} icon={Gift} label={t('createOrder.quick.gift')} tone="gift">
            <span className="text-base font-semibold">
              {g.code
                ? t('customers.perks.code', { code: g.code, value: perkGiftValue(g, t) })
                : perkGiftValue(g, t)}
            </span>
            {g.expiresAt ? (
              <span className="block text-xs text-muted-foreground">
                {t('bonus.gift.until', { date: formatDate(g.expiresAt) })}
              </span>
            ) : null}
          </FactRow>
        ))}
        {p && p.debt > 0 ? (
          <FactRow icon={Wallet} label={t(`${K}.who.debt`)} tone="late">
            <span className="text-base font-semibold tabular-nums text-destructive">
              {formatMoney(p.debt)}
            </span>
            {p.debtDueAt ? (
              <span
                className={cn(
                  'block text-xs',
                  debtLate ? 'text-destructive' : 'text-muted-foreground',
                )}
              >
                {t(debtLate ? `${K}.who.debtDuePassed` : `${K}.who.debtDue`, {
                  date: formatDate(p.debtDueAt),
                })}
              </span>
            ) : null}
          </FactRow>
        ) : null}
        {p ? (
          <FactRow
            icon={PackageCheck}
            label={t(`${K}.who.openOrder`)}
            tone={running ? 'order' : undefined}
          >
            {running ? (
              <>
                <span className="text-base">{orderLink(running)}</span>
                <span className="block text-xs text-muted-foreground">
                  {orderStatus[running.status as keyof typeof orderStatus] ?? running.status}
                </span>
              </>
            ) : (
              <>
                <span className="text-base font-semibold">{t(`${K}.who.noOpenOrder`)}</span>
                {last ? (
                  <span className="block text-xs text-muted-foreground">
                    {t(`${K}.who.last`)} {orderLink(last)}, {formatDate(last.createdAt)}
                  </span>
                ) : null}
              </>
            )}
          </FactRow>
        ) : null}
        {c.phoneNumber ? (
          <FactRow icon={Phone} label={t(`${K}.fact.phone`)}>
            <a
              href={toTelHref(c.phoneNumber) ?? undefined}
              className="font-medium tabular-nums underline-offset-2 hover:underline"
            >
              {formatPhoneOrDash(c.phoneNumber)}
            </a>
            {p?.phone2 ? (
              <a
                href={toTelHref(p.phone2) ?? undefined}
                className="block tabular-nums text-muted-foreground underline-offset-2 hover:underline"
              >
                {formatPhoneOrDash(p.phone2)}
              </a>
            ) : null}
          </FactRow>
        ) : request.status === 'pending' && canWork ? (
          <PhoneEntry requestId={request.id} />
        ) : null}
      </div>
    </FactCard>
  );
}

/** Raqami yo'q odam (Instagram, bot mehmoni): aytgan raqami shu yerda yoziladi. */
function PhoneEntry({ requestId }: { requestId: string }) {
  const { t } = useTranslation();
  const attach = useAttachOrderRequestPhone();
  const [phone, setPhone] = useState('');
  const save = async () => {
    try {
      await attach.mutateAsync({ id: requestId, phone });
      toast.success(t('orderRequests.instagram.phoneSaved'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };
  return (
    <FactRow icon={Phone} label={t('orderRequests.instagram.phoneLabel')}>
      <div className="mt-1 flex gap-2">
        <Input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+998 90 123 45 67"
          aria-label={t(`${K}.fact.phone`)}
          className="min-w-0"
        />
        <Button
          variant="outline"
          className="h-auto shrink-0"
          disabled={phone.replace(/\D/g, '').length < 9 || attach.isPending}
          onClick={() => void save()}
        >
          {t('orderRequests.instagram.phoneSave')}
        </Button>
      </div>
    </FactRow>
  );
}

/** Kam kerak bo'ladigani: qayerdan bilgan, bahosi, ulangan hisoblari. */
export function RequestMoreFacts({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const p = request.profile;
  const username = request.instagram?.username;
  const from = [
    requestSourceLabel(request, t),
    request.announcement
      ? t('orderRequests.fromAnnouncement', { title: request.announcement.title })
      : null,
    request.article ? t('orderRequests.fromArticle', { title: request.article.title }) : null,
  ]
    .filter(Boolean)
    .join('. ');
  return (
    <FactCard title={t(`${K}.who.more`)}>
      <div>
        <FactRow icon={MessageSquareText} label={t(`${K}.who.from`)}>
          {from}
        </FactRow>
        {username || p?.telegramLinked ? (
          <FactRow icon={Link2} label={t(`${K}.who.linked`)}>
            {username ? (
              <span className="flex items-center gap-1.5">
                <InstagramGlyph className="size-3.5 text-muted-foreground" />@{username}
              </span>
            ) : null}
            {p?.telegramLinked ? (
              <span className="flex items-center gap-1.5">
                <TelegramGlyph className="size-3.5 text-muted-foreground" />
                {t(`${K}.who.telegramBot`)}
              </span>
            ) : null}
          </FactRow>
        ) : null}
        {p ? (
          <FactRow icon={Megaphone} label={t(`${K}.who.source`)}>
            {p.campaignName ? (
              t(`${K}.who.campaign`, { name: p.campaignName })
            ) : p.sourceAsked ? (
              formatCustomerSource(p as Parameters<typeof formatCustomerSource>[0], t)
            ) : (
              <Muted>{t(`${K}.who.sourceNotAsked`)}</Muted>
            )}
          </FactRow>
        ) : null}
        {p?.rating ? (
          <FactRow icon={Star} label={t(`${K}.who.rating`)}>
            {t(`${K}.who.ratingValue`, {
              avg: String(p.rating.avg).replace('.', ','),
              count: p.rating.count,
            })}
          </FactRow>
        ) : null}
      </div>
    </FactCard>
  );
}

/**
 * «Nima xohlaydi» — faqat MA'LUM narsalar (2026-11-21, rahbar: «oddiy
 * qo'ng'iroqda unisi kiritilgan, bunisi yo'q deb chiqadimi?»). Maydonlar
 * botdagi formadan; qo'ng'iroq yoki yozishmada bo'sh qator chizilmaydi,
 * hech narsa bo'lmasa — kanalga qarab bitta jumla.
 */
export function RequestWantFacts({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const address = addressText([request.addressText ?? request.customer.address]) || null;
  // «Qachon» — faqat mijoz botda o'zi tanlagan bo'lsa; boshqa kanalda
  // `agree` — tizim qo'ygan standart, mijoz aytgani emas.
  const when =
    request.preferredOn || request.preferredWhen !== 'agree' || request.source === 'telegram'
      ? request.preferredWhen
      : null;
  const byPhone = ['call', 'missed_call', 'outreach'].includes(request.source);
  const any =
    !!request.fulfillmentMode ||
    request.services.length > 0 ||
    !!when ||
    !!address ||
    !!request.promoCode ||
    !!request.comment;
  return (
    <FactCard title={t(`${K}.want.title`)}>
      {/* AI yig'gani mijozning o'zi to'ldirgan forma emas — operator bilsin. */}
      {any && request.brief?.filled ? (
        <p className="flex items-center gap-1.5 pb-1 text-xs text-muted-foreground">
          <Sparkles className="size-3.5 shrink-0 text-primary" />
          {t(`${K}.brief.filled`)}
        </p>
      ) : null}
      {any ? (
        <div>
          {request.fulfillmentMode ? (
            <FactRow icon={Truck} label={t('orderRequests.rows.mode')}>
              {t(`orderRequests.mode.${request.fulfillmentMode}`)}
              <RequestTypeMark request={request} />
            </FactRow>
          ) : null}
          {request.services.length ? (
            <FactRow icon={Sparkles} label={t(`${K}.requestCard.services`)}>
              <RequestServiceLines services={request.services} />
            </FactRow>
          ) : null}
          {when ? (
            <FactRow icon={CalendarClock} label={t(`${K}.fact.when`)}>
              <WhenFact
                when={when}
                createdAt={request.submittedAt ?? request.createdAt}
                on={request.preferredOn}
                time={request.preferredTime}
              />
            </FactRow>
          ) : null}
          {address ? (
            <FactRow icon={MapPin} label={t('orderRequests.rows.address')}>
              {address}
              {request.outsideAreaKm != null ? (
                <span className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                  <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-amber-500" />
                  {t('orderRequests.outsideArea', { km: areaKmText(request.outsideAreaKm) })}
                </span>
              ) : null}
            </FactRow>
          ) : null}
          {request.promoCode ? (
            <FactRow icon={TicketPercent} label={t('orderRequests.promo.label')}>
              <RequestPromo request={request} />
            </FactRow>
          ) : null}
          {request.comment ? (
            <FactRow icon={MessageSquareText} label={t('orderRequests.rows.comment')}>
              <span className="whitespace-pre-wrap">{request.comment}</span>
            </FactRow>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {request.source === 'missed_call' && !request.firstContactAt
            ? t(`${K}.want.emptyMissed`)
            : byPhone ? t(`${K}.want.emptyCall`) : t(`${K}.want.emptyChat`)}
        </p>
      )}
    </FactCard>
  );
}

/** «· Tezkor» — yuvish turi yonida; standartda yozilmaydi (u odatiy holat). */
export function RequestTypeMark({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  return request.orderType === 'express' ? (
    <span className="font-semibold text-amber-700 dark:text-amber-400">, {lowerFirst(t('orderType.express'))}</span>
  ) : null;
}

/**
 * Buyum va miqdor — har xizmat o'z qatorida («Gilam · 2 ta · 3×4; 2×3 m»),
 * ostida xizmat nomi faqat buyumdan farq qilsa («Gilam yuvish»). Ilgari
 * bitta «Xizmat: Gilam» qatori edi — nima yuvilishi ham, qancha ekani ham
 * noaniq edi.
 */
export function RequestServiceLines({ services }: { services: OrderRequest['services'] }) {
  const { t } = useTranslation();
  return (
    <ul className="grid gap-1">
      {services.map((s) => {
        const service = requestServiceName(s);
        return (
          <li key={s.id}>
            <span className="font-medium">{requestItemText(s)}</span>
            {service ? (
              <span className="block text-xs text-muted-foreground">
                {t(`${K}.requestCard.service`, { name: service })}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * «Qachon» — aniq SANA bilan: botdagi «Bugun» so'rov kunining bugunisi, 6
 * kundan keyin ham «Bugun» deb yozilardi. O'tib ketgan bo'lsa shuni aytadi.
 */
export function WhenFact({
  when,
  createdAt,
  on,
  time,
}: {
  when: string;
  createdAt: string;
  /** Yozishmada aytilgan aniq kun va soat — ustun. */
  on?: string | null;
  time?: string | null;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  if (!on && when !== 'today' && when !== 'tomorrow') return <>{t(`orderRequests.when.${when}`)}</>;
  const day = businessDayKey(createdAt);
  const target = new Date(`${on ?? day}T12:00:00+05:00`);
  if (!on && when === 'tomorrow') target.setUTCDate(target.getUTCDate() + 1);
  const targetKey = businessDayKey(target.toISOString());
  const past = targetKey < businessDayKey(new Date().toISOString());
  return (
    <>
      {formatDate(target.toISOString())}
      {on && time ? `, ${t(`${K}.brief.at`, { time })}` : null}
      {past ? (
        <span className="ml-1 text-xs text-amber-700 dark:text-amber-400">
          ({t(`${K}.nextStep.passed`)})
        </span>
      ) : null}
    </>
  );
}
