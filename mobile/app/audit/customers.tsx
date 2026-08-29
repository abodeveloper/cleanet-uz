import { AuditListScreen } from '~/features/audit/AuditListScreen';
import { useTranslation } from '~/i18n';

/** Domen nazorat jurnali — `/audit/domain` ning shu bo'limga tegishli kesimi. */
interface DomainAuditRow {
  id: string;
  entityType: string;
  action: 'create' | 'update' | 'delete';
  actorName: string | null;
  actorRole: string | null;
  note: string | null;
  createdAt: string;
}

export default function CustomersAuditScreen() {
  const { t } = useTranslation();

  return (
    <AuditListScreen<DomainAuditRow>
      title={t('auditHub.customers.title')}
      subtitle={t('auditHub.customers.description')}
      url="/audit/domain"
      queryKey={['audit', 'domain', 'customer']}
      params={{ category: 'customers' }}
      filters={[
        { value: 'all', label: t('common.dateFilter.all') },
        { value: 'create', label: t('auditHub.domain.action.create') },
        { value: 'update', label: t('auditHub.domain.action.update') },
        { value: 'delete', label: t('auditHub.domain.action.delete') },
      ]}
      mapRow={(row) => ({
        id: row.id,
        title: t(`auditHub.domain.entity.${row.entityType}`),
        badge: t(`auditHub.domain.action.${row.action}`),
        tone:
          row.action === 'create'
            ? 'success'
            : row.action === 'delete'
              ? 'destructive'
              : 'info',
        actor: row.actorName,
        actorRole: row.actorRole,
        note: row.note,
        createdAt: row.createdAt,
      })}
    />
  );
}
