import { TicketPercent } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import type { OrderRequest } from '@/modules/order-requests';
import { promotionRewardText, useOrderPromoCheck } from '@/modules/promotions';
import { QuickOrderRow } from './QuickOrderRow';

/** So'rovdagi promokod: ishlasa nima berishi, o'tmasa sababi (mijozga aytiladi). */
export function QuickPromoRow({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const code = request.promoCode ?? '';
  const { data } = useOrderPromoCheck(code, request.customer.id ?? '');
  const bad = data && !data.ok;
  return (
    <QuickOrderRow
      icon={TicketPercent}
      tone={bad ? 'bad' : 'gift'}
      label={t('orderRequests.promo.label')}
      value={code}
      sub={
        data ? (
          data.ok ? (
            t('orderRequests.promo.works', { reward: promotionRewardText(data.offer, t, formatMoney) })
          ) : (
            <span className="font-medium text-destructive">{t(`promotions.rejection.${data.reason}`)}</span>
          )
        ) : null
      }
    />
  );
}
