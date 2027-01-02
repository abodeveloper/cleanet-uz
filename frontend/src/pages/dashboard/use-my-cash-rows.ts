import { Banknote, TriangleAlert } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { inStage, sumAmount, useMyPendingHandovers } from '@/modules/payments';
import type { TodoRow } from './_components/TodoList';

/** Xodim qo'lidagi naqd: «Topshirdim» bosilgani bu yerda ko'rinmaydi, u endi kassirning ishi. */
export function useMyCashRows(): { rows: TodoRow[]; hasCash: boolean } {
  const { t } = useTranslation();
  const payments = useMyPendingHandovers().data ?? [];
  const answer = inStage(payments, 'answer');
  const hand = inStage(payments, 'hand');
  const rows: TodoRow[] = [];
  if (answer.length)
    rows.push({
      key: 'shortAnswer',
      icon: TriangleAlert,
      tone: 'red',
      title: t('roleHome.shortAnswer.title', { amount: formatMoney(sumAmount(answer)) }),
      text: t('roleHome.shortAnswer.text'),
      to: '/my-cash',
      action: t('nav.myCash'),
    });
  if (hand.length)
    rows.push({
      key: 'cash',
      icon: Banknote,
      tone: 'amber',
      title: t('roleHome.inHand', { amount: formatMoney(sumAmount(hand)) }),
      text: t('roleHome.inHandCount', { count: new Set(hand.map((p) => p.order.id)).size }),
      to: '/my-cash',
      action: t('nav.myCash'),
    });
  return { rows, hasCash: hand.length > 0 };
}
