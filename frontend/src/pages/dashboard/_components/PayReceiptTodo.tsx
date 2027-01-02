import { HandCoins } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { useMyPayReceipts } from '@/modules/payroll';
import { HomeSection } from './HomeSection';
import { TodoList } from './TodoList';

/** Bosh sahifada: javob kutayotgan pul bitta qatorda, javobning o'zi «Hisobim»da. */
export function PayReceiptTodo() {
  const { t } = useTranslation();
  const rows = (useMyPayReceipts().data ?? []).filter((r) => r.state !== 'not_received');
  if (!rows.length) return null;
  return (
    <HomeSection title={t('payReceipt.title')}>
      <TodoList
        rows={[
          {
            key: 'payReceipt',
            icon: HandCoins,
            tone: 'amber',
            title: t('roleHome.payReceipt.title', {
              amount: formatMoney(rows.reduce((sum, r) => sum + r.amount, 0)),
            }),
            text: t('roleHome.payReceipt.text'),
            to: '/my-account',
            action: t('nav.myAccount'),
          },
        ]}
      />
    </HomeSection>
  );
}
