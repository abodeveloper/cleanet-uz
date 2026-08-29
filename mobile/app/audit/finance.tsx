import { AuditListScreen } from '~/features/audit/AuditListScreen';
import { useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

interface FinancialAuditRow {
  id: string;
  entityType: string;
  action: string;
  amount: string | null;
  note: string | null;
  actorName: string | null;
  actorRole: string | null;
  createdAt: string;
}

/** Moliya o'zgarishlari jurnali — tahrir, o'chirish va qaytarishlar izi. */
export default function FinanceAuditScreen() {
  const { t } = useTranslation();

  return (
    <AuditListScreen<FinancialAuditRow>
      title={t('finance.audit.title')}
      subtitle={t('finance.audit.description')}
      url="/reports/finance/audit"
      queryKey={['audit', 'finance']}
      mapRow={(row) => ({
        id: row.id,
        title: t(`finance.audit.action.${row.action}`),
        badge: row.amount ? formatMoney(row.amount) : undefined,
        tone: 'warning',
        actor: row.actorName,
        actorRole: row.actorRole,
        note: row.note,
        createdAt: row.createdAt,
      })}
    />
  );
}
