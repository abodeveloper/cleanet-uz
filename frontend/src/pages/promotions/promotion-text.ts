import { useTranslation } from '@/i18n';
import { formatDayMonthLong } from '@/lib/format-date';
import { formatMoney } from '@/lib/number-format';
import type { Promotion } from '@/modules/promotions';
import { useLocaleStore } from '@/stores/locale-store';
import type { PromotionWarning } from './promotion-attention';
import { channelKey } from './promotion-templates';

const K = 'promotions.card';
const year = (d: string | Date) => new Date(new Date(d).getTime() + 5 * 3_600_000).getUTCFullYear();
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Aksiyani so'z bilan aytish — karta va jadval bir xil gapirsin. */
export function usePromotionText() {
  const { t } = useTranslation();
  const locale = useLocaleStore((s) => s.locale);

  /** Shu yilgi sana yilsiz: «26-dekabr»; boshqa yil — «13-yanvar 2027». */
  const day = (d: string) => {
    const short = formatDayMonthLong(d, locale);
    if (year(d) === year(new Date())) return short;
    return locale === 'en' ? `${short}, ${year(d)}` : `${short} ${year(d)}`;
  };

  /** Chegirma sharti: chegarasi, kimga, qancha summadan. */
  const conditions = (p: Promotion): string => {
    const parts: string[] = [];
    if (p.maxDiscount) parts.push(t(`${K}.cap`, { amount: formatMoney(Number(p.maxDiscount)) }));
    if (p.kind === 'channel') parts.push(t(`promotions.row.${channelKey('channelFirst', p.channels)}`));
    if (p.kind === 'referral') {
      parts.push(t(`${K}.toFriend`), t('promotions.row.referral', { amount: formatMoney(Number(p.referrerRewardAmount) || 0) }));
    }
    if (p.kind === 'code' && p.newCustomersOnly) parts.push(t('promotions.page.newOnly'));
    if (p.minOrderAmount) parts.push(t('promotions.row.minOrder', { amount: formatMoney(Number(p.minOrderAmount)) }));
    return capital(parts.length ? parts.join(', ') : t(`${K}.noConditions`));
  };

  const warning = (w: PromotionWarning): string => {
    const parts: string[] = [];
    if (w.endsInDays != null) {
      parts.push(
        w.endsInDays === 0
          ? t('promotions.attention.today')
          : w.endsInDays === 1
            ? t('promotions.attention.tomorrow')
            : t('promotions.attention.inDays', { count: w.endsInDays }),
      );
    }
    if (w.limitLeft != null) parts.push(t('promotions.attention.limitLeft', { count: w.limitLeft }));
    if (w.unused) parts.push(t(`promotions.attention.${w.unused.never ? 'neverUsed' : 'notUsedSince'}`, { count: w.unused.weeks }));
    return capital(parts.join(', '));
  };

  /** «20%» yoki «20 000 so'm» — kartadagi katta yozuv. */
  const rewardValue = (p: Promotion): string =>
    p.rewardType === 'percent' ? `${Number(Number(p.rewardValue).toFixed(2))}%` : formatMoney(Number(p.rewardValue));

  return { day, conditions, warning, rewardValue };
}
