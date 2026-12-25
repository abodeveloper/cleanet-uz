import { addressText } from '@/modules/customers/address-details';
import { lowerFirst } from '@/modules/text/join-text';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CalendarClock,
  Clock,
  Coins,
  Gift,
  Link2,
  MapPin,
  Megaphone,
  Phone,
  Send as TelegramGlyph,
  ShoppingBag,
  Sparkles,
  Star,
  TicketPercent,
  Truck,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { perkGiftValue } from '@/modules/customers/utils/perks';
import { RequestPromo } from '@/components/order-requests/RequestPromo';
import { LeadAvatar } from '@/components/order-requests/LeadAvatar';
import { areaKmText } from '@/modules/customers/service-area';
import { businessDayKey } from '@/lib/format-date';
import {
  requestDisplayName,
  requestItemText,
  requestServiceName,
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

/**
 * O'ng ustun BO'LIMI — o'z kartasida (2026-11-21, rahbar: «ma'lumotlar
 * ko'rinishi yoqmayapti»): sarlavha ikonka bilan, ostida faktlar.
 */
export function FactCard({
  title,
  icon: Icon,
  action,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-2.5 rounded-xl border border-border/60 bg-card p-3 shadow-sm">
      <div className="flex items-center gap-2">
        {Icon ? <Icon className="size-3.5 text-muted-foreground" /> : null}
        <h3 className="flex-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * Bitta fakt: ikonka, ustida kichik yorliq, ostida qiymat. Ikki ustunli
 * jadval tor ustunda yorliqni ham, qiymatni ham ikki-uch qatorga bo'lardi.
 */
function FactRow({
  icon: Icon,
  label,
  tone,
  children,
}: {
  icon: LucideIcon;
  label: string;
  tone?: 'late' | 'bonus' | 'gift';
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span
        className={cn(
          'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg',
          tone === 'late'
            ? 'bg-destructive/10 text-destructive'
            : tone === 'bonus'
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
              : tone === 'gift'
                ? 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300'
                : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <div className="break-words text-sm">{children}</div>
      </div>
    </div>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-muted-foreground">{children}</span>;
}

const STAGE_TONE: Record<string, string> = {
  lead: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  customer: 'bg-primary/10 text-primary',
  regular: 'bg-primary/15 text-primary',
  lapsed: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
};

/** «Kim bu?» — odam kartasi: kim, holati, telefoni; ostida faktlar. */
export function RequestWhoFacts({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { orderStatus } = useLabels();
  const now = useNow();
  const p = request.profile;
  const c = request.customer;
  const name = requestDisplayName(request, t);
  const phone = c.phoneNumber ? formatPhoneOrDash(c.phoneNumber) : null;
  const tel = toTelHref(c.phoneNumber);
  const debtLate = p?.debtDueAt ? new Date(p.debtDueAt).getTime() < now : false;
  return (
    <FactCard title={t(`${K}.who.title`)}>
      <div className="flex items-center gap-3">
        <LeadAvatar
          name={name}
          src={request.instagram?.profilePic ?? null}
          source={request.source}
          size="lg"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="truncate font-semibold">{name}</p>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {p ? (
              <>
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 font-medium',
                    STAGE_TONE[p.stage] ?? 'bg-muted text-muted-foreground',
                  )}
                >
                  {t(`customers.stageBadge.${p.stage}`)}
                </span>
                <Muted>
                  {p.ordersCount > 0
                    ? t(`${K}.who.orders`, { count: p.ordersCount })
                    : t(`${K}.who.noOrders`)}
                </Muted>
              </>
            ) : (
              <Muted>{t(`${K}.who.notInBase`)}</Muted>
            )}
          </div>
        </div>
      </div>

      {phone ? (
        <div className="grid gap-1">
          <a
            href={tel ?? undefined}
            className="flex items-center gap-2 rounded-lg bg-muted/60 px-2.5 py-2 text-sm font-medium tabular-nums transition-colors hover:bg-muted"
          >
            <Phone className="size-3.5 text-primary" />
            <span className="min-w-0 flex-1 truncate">{phone}</span>
          </a>
          {/* Ikkinchi raqam — o'z qatorida (yonma-yon qo'yilganda qirqilardi). */}
          {p?.phone2 ? (
            <a
              href={toTelHref(p.phone2) ?? undefined}
              className="flex items-center gap-2 rounded-lg px-2.5 py-1 text-xs tabular-nums text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
            >
              <Phone className="size-3 opacity-70" />
              {formatPhoneOrDash(p.phone2)}
            </a>
          ) : null}
        </div>
      ) : (
        <p className="rounded-lg bg-muted/60 px-2.5 py-2 text-sm text-muted-foreground">
          {t(`${K}.fact.phone`)}: {t(`${K}.fact.none`)}
        </p>
      )}

      <div className="grid gap-2.5">
        {p?.lastOrder ? (
          <FactRow icon={ShoppingBag} label={t(`${K}.who.lastOrder`)}>
            <Link
              to={`/orders/${p.lastOrder.id}`}
              className="font-semibold text-primary underline-offset-2 hover:underline"
            >
              №{' '}{p.lastOrder.orderNumber}
            </Link>
            <span className="block text-xs text-muted-foreground">
              {orderStatus[p.lastOrder.status as keyof typeof orderStatus] ?? p.lastOrder.status}
              {', '}
              {formatDate(p.lastOrder.createdAt)}
            </span>
          </FactRow>
        ) : null}
        {/* Bonus va sovg'a — suhbat paytida ko'z oldida (egasi, 2026-12-25). */}
        {p?.perks && p.perks.bonus > 0 ? (
          <FactRow icon={Coins} label={t('customers.perks.bonusLabel')} tone="bonus">
            <span className="font-semibold tabular-nums">{formatMoney(p.perks.bonus)}</span>
            {p.perks.bonusExpiry ? (
              <span className="block text-xs text-muted-foreground">
                {t('customers.perks.burns', {
                  amount:
                    p.perks.bonusExpiry.amount < p.perks.bonus
                      ? `${formatMoney(p.perks.bonusExpiry.amount)} `
                      : '',
                  date: formatDate(p.perks.bonusExpiry.at),
                })}
              </span>
            ) : null}
          </FactRow>
        ) : null}
        {p?.perks?.gifts.map((g) => (
          <FactRow key={g.id} icon={Gift} label={t('createOrder.quick.gift')} tone="gift">
            <span className="font-semibold">
              {g.code ? t('customers.perks.code', { code: g.code, value: perkGiftValue(g, t) }) : perkGiftValue(g, t)}
            </span>
            {g.expiresAt ? (
              <span className="block text-xs text-muted-foreground">
                {t('bonus.gift.until', { date: formatDate(g.expiresAt) })}
              </span>
            ) : null}
          </FactRow>
        ))}
        {p && p.debt > 0 ? (
          <FactRow icon={Wallet} label={t(`${K}.who.debt`)} tone={debtLate ? 'late' : undefined}>
            <span className={cn('font-semibold', debtLate && 'text-destructive')}>
              {formatMoney(p.debt)}
            </span>
            {p.debtDueAt ? (
              <span className={cn('block text-xs', debtLate ? 'text-destructive' : 'text-muted-foreground')}>
                {t(debtLate ? `${K}.who.debtDuePassed` : `${K}.who.debtDue`, {
                  date: formatDate(p.debtDueAt),
                })}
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
        {request.instagram?.username || p?.telegramLinked ? (
          <FactRow icon={Link2} label={t(`${K}.who.linked`)}>
            <span className="flex flex-wrap gap-x-3 gap-y-0.5">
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
    request.preferredWhen !== 'agree' || request.source === 'telegram'
      ? request.preferredWhen
      : null;
  const byPhone = ['call', 'missed_call', 'outreach'].includes(request.source);
  const any = !!request.fulfillmentMode || request.services.length > 0 || !!when || !!address || !!request.promoCode;
  return (
    <FactCard title={t(`${K}.want.title`)}>
      {any ? (
        <div className="grid gap-2.5">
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
              <WhenFact when={when} createdAt={request.submittedAt ?? request.createdAt} />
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
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {byPhone ? t(`${K}.want.emptyCall`) : t(`${K}.want.emptyChat`)}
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
export function WhenFact({ when, createdAt }: { when: string; createdAt: string }) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  if (when !== 'today' && when !== 'tomorrow') return <>{t(`orderRequests.when.${when}`)}</>;
  const day = businessDayKey(createdAt);
  const target = new Date(`${day}T12:00:00+05:00`);
  if (when === 'tomorrow') target.setUTCDate(target.getUTCDate() + 1);
  const targetKey = businessDayKey(target.toISOString());
  const past = targetKey < businessDayKey(new Date().toISOString());
  return (
    <>
      {formatDate(target.toISOString())}
      {past ? (
        <span className="ml-1 text-xs text-amber-700 dark:text-amber-400">
          ({t(`${K}.nextStep.passed`)})
        </span>
      ) : null}
    </>
  );
}
