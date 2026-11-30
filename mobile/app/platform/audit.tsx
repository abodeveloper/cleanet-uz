import { AuditListScreen } from '~/features/audit/AuditListScreen';
import { useTranslation } from '~/i18n';

interface PlatformAuditRow {
  id: string;
  entityType: string;
  action: string;
  companyName: string | null;
  actorName: string | null;
  actorRole: string | null;
  note: string | null;
  createdAt: string;
}

/**
 * Platforma jurnali — korxona ochish/arxivlash va obuna amallari.
 * Korxona ichidagi «Nazorat jurnali» tenant bilan chegaralangan, shuning
 * uchun bu izlar alohida sahifada (docs/agents/platform.md qoidasi).
 */
export default function PlatformAuditScreen() {
  const { t } = useTranslation();

  return (
    <AuditListScreen<PlatformAuditRow>
      title={t('platformAudit.title')}
      subtitle={t('platformAudit.description')}
      url="/platform/audit"
      queryKey={['platform', 'audit']}
      mapRow={(row) => ({
        id: row.id,
        title: row.companyName ?? t('auditHub.domain.entity.company'),
        badge: t(`auditHub.domain.action.${row.action}`),
        tone: row.action === 'delete' ? 'destructive' : 'info',
        actor: row.actorName,
        actorRole: row.actorRole,
        note: row.note ? t(`platformAudit.notes.${row.note}`) : null,
        createdAt: row.createdAt,
      })}
    />
  );
}
