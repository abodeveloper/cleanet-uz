import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import type { Promotion, PromotionReportRow } from '@/modules/promotions';
import { isLimitNear, limitUsed, promotionWarning, type PromotionWarning } from './promotion-attention';
import { KIND_LOOK, STATUS_PILL } from './promotion-look';
import { PromoCode } from './PromoCode';
import { usePromotionText } from './promotion-text';

const K = 'promotions.card';

/**
 * Ishlayotgan yoki rejadagi aksiya — kupon karta (rahbar A variantni tanladi,
 * 2026-12-24): tepada nomi va kodi, o'rtada katta chegirma, pastda muddat, bu
 * oygi natija va limit; ogohlantirish tugmasi bilan shu kartaning o'zida.
 * Rejected: ustunli jadval (ogohlantirish alohida ro'yxatda qolardi) va
 * «kod aytadi / o'zi qo'llanadi» guruhlari (chegirma summasi sig'masdi).
 *
 * Butun karta bosiladi (`after:inset-0`), ogohlantirish tugmasi uning ustida.
 */
export function PromotionCard({
  promotion: p,
  month,
  monthKnown,
  now,
}: {
  promotion: Promotion;
  month: PromotionReportRow | undefined;
  /** Oylik hisobot keldimi — kelmaguncha «Ishlatilmadi» deyilmaydi. */
  monthKnown: boolean;
  now: Date;
}) {
  const { t } = useTranslation();
  const text = usePromotionText();
  const { icon: Icon, tile } = KIND_LOOK[p.kind];
  const warning = promotionWarning(p, now);
  const scheduled = p.status === 'scheduled';
  const used = limitUsed(p);

  return (
    <Card className="relative flex h-full flex-col gap-0 overflow-hidden py-0 transition-colors hover:border-primary/40">
      <div className="flex items-start gap-3 p-5 pb-4">
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', tile)}>
          <Icon className="size-5" aria-hidden />
        </span>
        {/* Uzun kod nom ostiga tushadi — yonida qolsa nomni harflab siqardi. */}
        <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3 gap-y-2">
          <div className="min-w-0 flex-1 basis-36">
            <h3 className="break-words font-semibold leading-snug">
              <Link
                to={`/promotions/${p.id}`}
                className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
              >
                {p.name}
              </Link>
            </h3>
            <p className="text-sm leading-snug text-muted-foreground">{t(`${K}.kind.${p.kind}`)}</p>
          </div>
          {p.code ? <PromoCode code={p.code} /> : null}
        </div>
      </div>
      <div className="mx-5 border-t border-dashed border-border" />
      <div className="space-y-1 px-5 py-4">
        <p className="text-2xl font-bold tracking-tight tabular-nums">
          {text.rewardValue(p)} <span className="text-base font-medium tracking-normal">{t(`${K}.discount`)}</span>
        </p>
        <p className="text-sm leading-snug text-muted-foreground">{text.conditions(p)}</p>
      </div>
      <dl className="space-y-2 px-5 pb-5 text-sm">
        {scheduled && p.startsAt ? (
          <Row label={t(`${K}.state`)}>
            <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', STATUS_PILL.scheduled)}>
              {t(`${K}.startsOn`, { date: text.day(p.startsAt) })}
            </span>
          </Row>
        ) : null}
        <Row label={t(`${K}.term`)}>
          {p.endsAt ? t('promotions.row.until', { date: text.day(p.endsAt) }) : t(`${K}.termOpen`)}
        </Row>
        {scheduled || !monthKnown ? null : month?.orders ? (
          <>
            <Row label={t(`${K}.month`)}>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {t('promotions.list.orders', { count: formatNumber(month.orders) })}
              </span>
            </Row>
            <Row label={t(`${K}.newCustomers`)}>{t(`${K}.count`, { count: formatNumber(month.newCustomers) })}</Row>
            <Row label={t(`${K}.given`)}>{formatMoney(month.discount)}</Row>
          </>
        ) : (
          <Row label={t(`${K}.month`)}>
            <span className="font-medium text-amber-700 dark:text-amber-400">{t(`${K}.unused`)}</span>
          </Row>
        )}
        {p.totalLimit ? (
          <div className="space-y-1.5">
            <Row label={t(`${K}.limit`)}>
              {t(`${K}.limitUsed`, { limit: formatNumber(p.totalLimit), used: formatNumber(used) })}
            </Row>
            <LimitBar value={Math.min(100, Math.round((used / p.totalLimit) * 100))} near={isLimitNear(p)} label={t(`${K}.limit`)} />
          </div>
        ) : null}
      </dl>
      {warning ? <Warning id={p.id} warning={warning} text={text.warning(warning)} /> : null}
    </Card>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right">{children}</dd>
    </div>
  );
}

function LimitBar({ value, near, label }: { value: number; near: boolean; label: string }) {
  return (
    <div
      className="h-1.5 overflow-hidden rounded-full bg-muted"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
    >
      <div className={cn('h-full rounded-full', near ? 'bg-amber-500' : 'bg-primary')} style={{ width: `${value > 0 ? Math.max(2, value) : 0}%` }} />
    </div>
  );
}

/**
 * Sabablar bitta gapda, tugma bitta: muddat yoki limit — formaga, ishlatilmagan
 * kod — aksiya sahifasiga («Mijozlar kodni qayerdan biladi?» tepada turadi).
 * Ilgari ishlatilmagan kod umumiy SMS matnlari ro'yxatini ochardi.
 */
function Warning({ id, warning: w, text }: { id: string; warning: PromotionWarning; text: string }) {
  const { t } = useTranslation();
  const action =
    w.endsInDays != null
      ? { label: t('promotions.attention.extend'), to: `/promotions/${id}/edit` }
      : w.limitLeft != null
        ? { label: t('promotions.attention.raiseLimit'), to: `/promotions/${id}/edit` }
        : { label: t('promotions.attention.spread'), to: `/promotions/${id}` };
  return (
    <div className="mt-auto flex items-center justify-between gap-3 border-t px-5 py-3">
      <p className="flex min-w-0 items-start gap-2 text-sm leading-snug text-amber-700 dark:text-amber-400">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span className="min-w-0">{text}</span>
      </p>
      <Button asChild variant="outline" size="sm" className="relative z-10 shrink-0">
        <Link to={action.to}>{action.label}</Link>
      </Button>
    </div>
  );
}
