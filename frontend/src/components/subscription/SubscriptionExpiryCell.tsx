import { Badge } from '@/components/ui/badge';
import { useFormatDate, useTranslation } from '@/i18n';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Ro'yxatdagi «tugash sanasi» katakchasi: sana + qolgan kun belgisi.
 *
 * Super admin ro'yxatni ko'zdan kechirganda kimga qo'ng'iroq qilish kerakligi
 * darhol ko'rinsin — shuning uchun sana yonida rangli qolgan kun turadi.
 */
export function SubscriptionExpiryCell({
  expiresAt,
  isUnlimited,
  archived = false,
}: {
  expiresAt: string | null;
  isUnlimited: boolean;
  /** Arxivlangan korxonada muddat kuchda emas. */
  archived?: boolean;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();

  if (archived) {
    return <span className="text-sm text-muted-foreground">—</span>;
  }

  // Qoida serverdagi `resolveSubscription` bilan bir xil bo'lishi shart:
  // bayroq yoqilgan YOKI sana umuman yo'q — ikkalasi ham cheksiz.
  // Cheksiz rejimda saqlangan sana ro'yxatda ko'rsatilmaydi (kuchda emas).
  if (isUnlimited || !expiresAt) {
    return <Badge variant="info">{t('subscription.unlimited')}</Badge>;
  }

  const daysLeft = Math.round(
    (new Date(expiresAt).setHours(0, 0, 0, 0) -
      new Date().setHours(0, 0, 0, 0)) /
      DAY_MS,
  );

  const variant =
    daysLeft < 0 ? 'danger' : daysLeft <= 3 ? 'warning' : daysLeft <= 7 ? 'default' : 'muted';

  return (
    <div className="flex items-center gap-2 whitespace-nowrap">
      <span className="text-sm">{formatDate(expiresAt)}</span>
      <Badge variant={variant}>
        {daysLeft < 0
          ? t('subscription.expiredAgo', { days: Math.abs(daysLeft) })
          : t('subscription.daysLeft', { days: daysLeft })}
      </Badge>
    </div>
  );
}
