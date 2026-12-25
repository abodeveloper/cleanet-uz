import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import type { OrderRequest } from '@/modules/order-requests';
import { promotionRewardText, useOrderPromoCheck } from '@/modules/promotions';

/**
 * Mijoz so'rovda yozgan promokod va u HOZIR ishlaydimi. Kod buyurtma ochilganda
 * o'zi qo'llanadi, operator esa uni faqat bildirishnomada ko'rardi: muddati
 * o'tib qolgan bo'lsa mijozga aytolmasdi (2026-12-25).
 */
export function RequestPromo({ request }: { request: Pick<OrderRequest, 'promoCode' | 'status' | 'customer'> }) {
  const { t } = useTranslation();
  const code = request.promoCode ?? '';
  const open = request.status === 'pending';
  const { data } = useOrderPromoCheck(open ? code : '', request.customer.id ?? '');
  if (!code) return null;
  return (
    <>
      <span className="font-medium">{code}</span>
      {open && data ? (
        <span className={cn('block text-xs', data.ok ? 'text-muted-foreground' : 'font-medium text-destructive')}>
          {data.ok
            ? t('orderRequests.promo.works', { reward: promotionRewardText(data.offer, t, formatMoney) })
            : t(`promotions.rejection.${data.reason}`)}
        </span>
      ) : null}
    </>
  );
}
