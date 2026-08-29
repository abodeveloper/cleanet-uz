import { AuditListScreen } from '~/features/audit/AuditListScreen';
import { useTranslation } from '~/i18n';

interface SecurityAuditRow {
  id: string;
  event: string;
  success: boolean;
  actorName: string | null;
  actorRole: string | null;
  phoneAttempt: string | null;
  targetUserName: string | null;
  ipAddress: string | null;
  createdAt: string;
}

/**
 * Xodimlar jurnali — xodim yaratish/tahrirlash/bloklash va parol tiklash.
 *
 * Manba `/audit/security?category=users`, `/audit/domain` EMAS: xodim
 * o'zgarishlari xavfsizlik jurnaliga yoziladi (domain audit'da `user`
 * degan tur umuman yo'q — ekran shu sababli 400 qaytarardi).
 */
export default function UsersAuditScreen() {
  const { t } = useTranslation();

  return (
    <AuditListScreen<SecurityAuditRow>
      title={t('auditHub.users.title')}
      subtitle={t('auditHub.users.description')}
      url="/audit/security"
      queryKey={['audit', 'security', 'users']}
      params={{ category: 'users' }}
      filters={[
        { value: 'all', label: t('common.dateFilter.all') },
        { value: 'true', label: t('security.audit.result.ok') },
        { value: 'false', label: t('security.audit.result.fail') },
      ]}
      filterKey="success"
      mapRow={(row) => ({
        id: row.id,
        title: t(`security.audit.event.${row.event}`),
        badge: row.success
          ? t('security.audit.result.ok')
          : t('security.audit.result.fail'),
        tone: row.success ? 'success' : 'destructive',
        actor: row.actorName ?? row.phoneAttempt,
        actorRole: row.actorRole,
        note: row.targetUserName,
        createdAt: row.createdAt,
      })}
    />
  );
}
