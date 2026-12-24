import { TicketPercent } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { promotionRewardText, type OrderPromotionView } from '@/modules/promotions';
import { PricingSummaryLine } from './PricingSummary';

/**
 * «Hisob» kartasidagi aksiya qatori. Qo'llanmagan bo'lsa SABABI yoziladi
 * (qo'lda chegirma yoki boshqa aksiya kattaroq / summa shartdan kam / hali
 * o'lchanmagan) —
 * operator «nega chegirma 0?» deb so'ramasin.
 */
export function OrderPromoLine({
  promotion: p,
  pending,
  onRemove,
}: {
  promotion: OrderPromotionView;
  /** O'lchov tugamagan — summa hali yakuniy emas. */
  pending: boolean;
  onRemove?: () => void;
}) {
  const { t } = useTranslation();
  const applied = p.appliedAmount > 0.009;
  const reward = promotionRewardText(p, t, formatMoney);
  const label = p.gift
    ? p.code
      ? t('orderDetail.promo.giftCodeLine', { code: p.code, reward })
      : t('orderDetail.promo.giftLine', { reward })
    : p.code
      ? t('orderDetail.promo.lineCode', { name: p.name, code: p.code, reward })
      : t('orderDetail.promo.line', { name: p.name, reward });

  const reason =
    applied || pending
      ? null
      : p.notAppliedReason === 'manual_bigger'
        ? t('orderDetail.promo.reasonManualBigger', { amount: formatMoney(p.potentialAmount) })
        : p.notAppliedReason === 'other_bigger'
          ? t('orderDetail.promo.reasonOtherBigger', { amount: formatMoney(p.potentialAmount) })
          : p.notAppliedReason === 'min_not_met' && p.minOrderAmount
          ? t('orderDetail.promo.reasonMinNotMet', { amount: formatMoney(Number(p.minOrderAmount)) })
          : p.notAppliedReason === 'not_measured'
            ? t('orderDetail.promo.reasonNotMeasured')
            : null;

  // Sovg'a: nima uchun va kim bergan — operator «bu chegirma qayerdan?» demasin.
  const who = p.gift
    ? [
        t(`bonus.gift.reason.${p.gift.reason}`),
        p.gift.forOrderNumber ? t('bonus.gift.forOrder', { number: p.gift.forOrderNumber }) : null,
        p.gift.givenByName,
      ]
        .filter(Boolean)
        .join(', ')
    : p.referral
    ? p.referral.role === 'friend'
      ? t('orderDetail.promo.referralFriend', { name: p.referral.personName ?? '—' })
      : t('orderDetail.promo.referralReward', { name: p.referral.personName ?? '—' })
    : p.source === 'operator'
      ? p.appliedByName
        ? t('orderDetail.promo.byOperator', { name: p.appliedByName })
        : null
      : t(`orderDetail.promo.bySource.${p.source}`);

  return (
    <div className="py-1">
      <PricingSummaryLine
        icon={TicketPercent}
        label={label}
        value={
          applied
            ? `−${formatMoney(p.appliedAmount)}`
            : pending
              ? '—'
              : t('orderDetail.promo.notApplied')
        }
        labelClassName={applied ? 'text-emerald-700 dark:text-emerald-400' : undefined}
        valueClassName={
          applied ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground text-sm'
        }
      />
      {reason ? (
        <p
          className={
            p.notAppliedReason === 'min_not_met'
              ? 'pl-5.5 text-xs text-amber-700 dark:text-amber-400'
              : 'pl-5.5 text-xs text-muted-foreground'
          }
        >
          {reason}
        </p>
      ) : null}
      {who || onRemove ? (
        <div className="flex justify-end gap-3 text-xs">
          {who ? <span className="text-muted-foreground">{who}</span> : null}
          {onRemove ? (
            <button type="button" className="text-destructive hover:underline" onClick={onRemove}>
              {t('orderDetail.promo.remove')}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
