import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { promotionRewardText, type Promotion } from '@/modules/promotions';

/**
 * «QISH25 kodi bilan 20% chegirma, buyurtma 200 000 so'm dan, 2-yanvar gacha.» —
 * SMS, e'lon va nusxa uchun bitta jumla. SHARTLARI ham yoziladi: ular
 * yozilmaganda mijoz kodni aytib, rad javobini olardi (2026-12-24).
 */
export function usePromoShareText(p: Promotion): string {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const reward = [promotionRewardText(p, t, formatMoney)];
  if (p.newCustomersOnly) reward.push(t('promotions.delivery.firstOrder'));
  if (p.minOrderAmount) reward.push(t('promotions.row.minOrder', { amount: formatMoney(Number(p.minOrderAmount)) }));
  const until = p.endsAt ? t('promotions.delivery.until', { date: formatDateAbsolute(p.endsAt) }) : '';
  return t('promotions.delivery.shareText', { code: p.code ?? '', reward: reward.join(', '), until });
}

/** E'lon sarlavhasi — chegirma. Aksiya nomi emas: forma «mijoz ko'rmaydi» deb va'da qilgan. */
export function usePromoAnnouncementTitle(p: Promotion): string {
  const { t } = useTranslation();
  return promotionRewardText({ ...p, maxDiscount: null }, t, formatMoney);
}
