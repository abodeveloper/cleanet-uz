import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, MessageSquare, MessageSquareOff, Send, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { HintedLabel } from '@/components/common';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import type { CustomerSmsOverview } from '@/modules/notifications';
import type { SmsBalanceOverview } from '@/modules/sms-balance';
import { SmsBalanceActions } from './SmsBalanceActions';
import { smsCount, smsVerdict, type SmsVerdictTone } from './sms-verdict';

const S = 'smsSection.account';

const TONE: Record<SmsVerdictTone, { icon: LucideIcon; className: string }> = {
  ok: { icon: CheckCircle2, className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  warn: { icon: AlertTriangle, className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  danger: { icon: AlertTriangle, className: 'bg-red-500/10 text-red-700 dark:text-red-400' },
  muted: { icon: MessageSquareOff, className: 'bg-muted text-muted-foreground' },
};
/** Holatni bitta gap bilan tushuntirish kerak bo'lmaganlar — belgining o'zi yetadi. */
const NO_TEXT = ['quota', 'unlimited'];

/**
 * Balans kartasi (rahbar tanlagan «katta balans» varianti, 2026-12-23): eng
 * kerakli raqam birinchi, SMS holati yonida, muammo va «To'ldirish» shu yerda.
 * Ilgari yettita bir xil karta edi — qaysi biri muhimligi bilinmasdi.
 */
export function SmsBalanceCard({ data, balance: b }: { data: CustomerSmsOverview; balance: SmsBalanceOverview }) {
  const { t } = useTranslation();
  const on = data.enabled && data.off !== 'platform' && data.off !== 'not_allowed';
  const verdict = smsVerdict(data, b, on);
  const { icon: Icon, className } = TONE[verdict.tone];
  const count = smsCount(b.balance, b.serviceSmsPrice);
  return (
    <Card className="py-0">
      <CardContent className="flex h-full flex-col p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-muted-foreground">{t(`${S}.balance`)}</h2>
          <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', className)}>
            <Icon className="size-3.5 shrink-0" aria-hidden />
            {t(`${S}.status.${verdict.key}.title`)}
          </span>
        </div>
        <p className="mt-3 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">{formatMoney(b.balance)}</p>
        <div className="mt-1.5 space-y-1 text-sm text-muted-foreground">
          {count > 0 ? <p>{t(`${S}.enough`, { count: formatNumber(count) })}</p> : null}
          {NO_TEXT.includes(verdict.key) ? null : (
            <p className={cn((verdict.tone === 'danger' || verdict.tone === 'warn') && 'text-foreground')}>
              {t(`${S}.status.${verdict.key}.text`)}
            </p>
          )}
          {verdict.missed > 0 ? <p>{t(`${S}.missed`, { count: formatNumber(verdict.missed) })}</p> : null}
        </div>
        <div className="mt-5 flex flex-wrap gap-2 max-sm:flex-col">
          <SmsBalanceActions primaryLabel={t(`${S}.topup`)} openFromLink />
          {/* O'chirgich «Avtomatik xabarlar» da — o'chiq bo'lsa yo'l shu yerdan. */}
          {verdict.key === 'off' ? (
            <Button asChild variant="outline">
              <Link to="/sms/auto">{t(`${S}.turnOn`)}</Link>
            </Button>
          ) : null}
        </div>
        {b.serviceSmsPrice || b.promoSmsPrice ? (
          <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-border/60 pt-4 text-sm lg:mt-auto">
            <Price label={t(`${S}.priceService`)} value={b.serviceSmsPrice} />
            <Price label={t(`${S}.pricePromo`)} value={b.promoSmsPrice} />
          </dl>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Price({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="flex flex-col justify-between gap-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value ? `≈ ${formatMoney(value)}` : '—'}</dd>
    </div>
  );
}

/**
 * «Shu oy»: tarifdagi tekin SMS va balansdan nima uchun qancha ketgani. Qatorlar
 * yig'indisi pastdagi jamiga teng — hali yakunlanmagan xabarnoma puli ham
 * o'z qatorida (ilgari u faqat jamida edi va sonlar qo'shilmasdi).
 */
export function SmsMonthSpendCard({ data, balance: b }: { data: CustomerSmsOverview; balance: SmsBalanceOverview }) {
  const { t } = useTranslation();
  const atCost = data.billing === 'at_cost';
  const limit = atCost ? 0 : data.limit;
  const used = Math.min(data.used, limit);
  const left = limit - used;
  const service = b.serviceThisMonth ?? { count: 0, spent: 0 };
  const held = b.promoThisMonth?.held ?? 0;
  const promo = (b.promoThisMonth?.spent ?? 0) + held;
  const serviceHint =
    service.count > 0
      ? t(`${S}.month.serviceCount`, { count: formatNumber(service.count) })
      : data.used > 0 && !atCost
        ? t(`${S}.month.serviceFree`)
        : t(`${S}.month.none`);
  return (
    <Card className="py-0">
      <CardContent className="flex h-full flex-col p-5 sm:p-6">
        <h2 className="text-sm font-medium text-muted-foreground">{t(`${S}.month.title`)}</h2>
        <div className="mt-3 space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-semibold">
              <HintedLabel label={t(`${S}.free.title`)} hint={t('customerMessages.month.longNote')} />
            </p>
            {limit > 0 ? (
              <p className="shrink-0 text-sm tabular-nums text-muted-foreground">
                <b className="text-foreground">{formatNumber(used)}</b> / {formatNumber(limit)}
              </p>
            ) : null}
          </div>
          {limit > 0 ? (
            <div
              className="h-2 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-label={t(`${S}.free.title`)}
              aria-valuemin={0}
              aria-valuemax={limit}
              aria-valuenow={used}
            >
              <div
                className={cn('h-full rounded-full', left > 0 ? 'bg-primary' : 'bg-amber-500')}
                style={{ width: `${used > 0 ? Math.max(2, (used / limit) * 100) : 0}%` }}
              />
            </div>
          ) : null}
          <p className="text-xs text-muted-foreground">
            {atCost
              ? t(`${S}.free.atCost`)
              : limit === 0
                ? t(`${S}.free.unlimited`, { count: formatNumber(data.used) })
                : left > 0
                  ? t(`${S}.free.left`, { count: formatNumber(left) })
                  : t(`${S}.free.used`)}
          </p>
        </div>
        <dl className="mt-6 divide-y divide-border/60 border-t border-border/60">
          <Spend icon={MessageSquare} label={t(`${S}.month.service`)} hint={serviceHint} value={service.spent} />
          <Spend
            icon={Send}
            label={t(`${S}.month.promo`)}
            hint={
              held > 0
                ? t(`${S}.month.held`, { sum: formatMoney(held) })
                : promo > 0
                  ? null
                  : t(`${S}.month.none`)
            }
            value={promo}
          />
          <div className="flex items-baseline justify-between gap-3 pt-3 text-sm">
            <dt className="font-medium">{t(`${S}.month.total`)}</dt>
            <dd className="shrink-0 font-bold tabular-nums">{formatMoney(service.spent + promo)}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

function Spend({ icon: Icon, label, hint, value }: { icon: LucideIcon; label: string; hint: string | null; value: number }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
        <Icon className="size-4" aria-hidden />
      </span>
      <dt className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
      </dt>
      <dd className="shrink-0 font-semibold tabular-nums">{formatMoney(value)}</dd>
    </div>
  );
}
