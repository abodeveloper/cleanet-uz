import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { promotionRewardText, type Promotion } from '@/modules/promotions';

/** «QISH25 kodi bilan 20% chegirma, 2-yanvar gacha.» — SMS, e'lon va nusxa uchun bitta jumla. */
export function usePromoShareText(p: Promotion): string {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const reward = promotionRewardText(p, t, formatMoney);
  const until = p.endsAt ? t('promotions.delivery.until', { date: formatDateAbsolute(p.endsAt) }) : '';
  return t('promotions.delivery.shareText', { code: p.code ?? '', reward, until });
}
