import { AuditListScreen } from '~/features/audit/AuditListScreen';
import { useTranslation } from '~/i18n';

interface OutboxRow {
  id: string;
  consumer: string;
  status: string;
  attempts: number;
  lastError: string | null;
  createdAt: string;
}

/**
 * Hodisa navbati — yetkazilmagan ish ko'rinadigan bo'lsin.
 *
 * Mobilda faqat KO'RISH: qayta urinish stol ishi (sababni tuzatib, keyin
 * qayta urish kerak), shuning uchun tugma web'da qoldirilgan.
 */
export default function PlatformOutboxScreen() {
  const { t } = useTranslation();

  return (
    <AuditListScreen<OutboxRow>
      title={t('platformOutbox.title')}
      subtitle={t('platformOutbox.description')}
      url="/platform/outbox"
      queryKey={['platform', 'outbox']}
      mapRow={(row) => ({
        id: row.id,
        title: t(`platformOutbox.consumer.${row.consumer}`),
        badge: t(`platformOutbox.status.${row.status}`),
        tone: row.status === 'failed' ? 'destructive' : 'info',
        actor: null,
        actorRole: null,
        note: row.lastError,
        createdAt: row.createdAt,
      })}
    />
  );
}
