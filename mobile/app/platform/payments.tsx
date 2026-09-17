import { AuditListScreen } from '~/features/audit/AuditListScreen';
import { useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

interface PlatformPaymentRow {
  id: string;
  companyName: string | null;
  amount: string;
  status: string;
  method: string;
  paidAt: string | null;
  createdAt: string;
}

/**
 * Obuna to‘lovlari — qaysi korxonadan qancha pul kelgani.
 * Mobilda faqat KO‘RISH (tuzatish korxona sahifasida / web’da).
 */
export default function PlatformPaymentsScreen() {
  const { t } = useTranslation();

  return (
    <AuditListScreen<PlatformPaymentRow>
      title={t('platformPayments.title')}
      subtitle={t('platformPayments.description')}
      url="/platform/payments"
      queryKey={['platform', 'payments']}
      mapRow={(row) => ({
        id: row.id,
        title: row.companyName ?? t('common.fields.company'),
        badge: `${formatMoney(row.amount)} · ${t(`subscription.invoiceStatus.${row.status}`)}`,
        tone:
          row.status === 'cancelled'
            ? 'destructive'
            : row.status === 'pending'
              ? 'warning'
              : 'info',
        actor: t(`subscription.methods.${row.method}`),
        actorRole: null,
        note: null,
        createdAt: row.paidAt ?? row.createdAt,
      })}
    />
  );
}
