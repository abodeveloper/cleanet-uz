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

/** Xavfsizlik jurnali — kirish, parol va rol o'zgarishlari. */
export default function SecurityAuditScreen() {
  const { t } = useTranslation();

  return (
    <AuditListScreen<SecurityAuditRow>
      title={t('security.audit.title')}
      subtitle={t('security.audit.description')}
      url="/audit/security"
      queryKey={['audit', 'security']}
      mapRow={(row) => ({
        id: row.id,
        title: t(`security.audit.event.${row.event}`),
        badge: row.success
          ? t('security.audit.result.ok')
          : t('security.audit.result.fail'),
        tone: row.success ? 'success' : 'destructive',
        actor: row.actorName ?? row.phoneAttempt,
        actorRole: row.actorRole,
        note: row.ipAddress,
        createdAt: row.createdAt,
      })}
    />
  );
}
