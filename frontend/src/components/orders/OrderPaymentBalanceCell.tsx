import {
  orderPaymentBalanceTextClass,
  resolveOrderPaymentCaption,
  resolveOrderPaymentDisplay,
  type OrderPaymentAmounts,
} from '@/modules/orders';
import { useTranslation } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';

/**
 * Buyurtmalar jadvalidagi «Qoldiq» ustuni.
 * To‘langan ≠ jami bo‘lsa ham kechish bilan yopilgan buyurtma qarzdek
 * ko‘rinmasin — faqat haqiqiy qoldiq sariq.
 */
export function OrderPaymentBalanceCell({
  order,
  className,
}: {
  order: OrderPaymentAmounts;
  className?: string;
}) {
  const { t } = useTranslation();
  const payment = resolveOrderPaymentDisplay(order);
  const caption = resolveOrderPaymentCaption(payment);

  let text: string;
  if (caption.kind === 'due') {
    text = formatMoney(caption.remaining);
  } else if (caption.kind === 'paid') {
    text = t('orders.payment.settled');
  } else if (caption.kind === 'waived') {
    text = t('common.fields.waived');
  } else {
    text = t('orders.payment.unpriced');
  }

  return (
    <span
      className={cn(
        'whitespace-nowrap tabular-nums',
        orderPaymentBalanceTextClass(payment.state),
        className,
      )}
    >
      {text}
    </span>
  );
}
