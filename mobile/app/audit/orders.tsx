import type { OrderActivityLog } from '@/modules/orders';
import { describeOrderActivity } from '@/modules/orders/utils/order-activity';
import { buildOrderAuditDetailLines } from '@/modules/orders/utils/order-audit-detail';
import { AuditListScreen } from '~/features/audit/AuditListScreen';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';

interface OrderActivityAuditRow {
  id: string;
  orderId: string;
  orderNumber: number | null;
  orderItemId: string | null;
  shortId: string | null;
  activityType: string;
  fromStatus: string | null;
  toStatus: string | null;
  performedById: string | null;
  performedByName: string | null;
  performedByRole: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

/**
 * Jurnal satri ulashilgan `describeOrderActivity` kutgan shaklga
 * o'giriladi — matn web bilan bir xil bo'lsin.
 */
function toActivityLog(row: OrderActivityAuditRow): OrderActivityLog {
  return {
    id: row.id,
    orderId: row.orderId,
    orderItemId: row.orderItemId,
    shortId: row.shortId,
    activityType: row.activityType,
    fromStatus: row.fromStatus,
    toStatus: row.toStatus,
    metadata: row.metadata ?? null,
    createdAt: row.createdAt,
    performedBy: row.performedByName
      ? { id: row.performedById ?? '', fullName: row.performedByName }
      : null,
    performedByRole: row.performedByRole,
  } as OrderActivityLog;
}

/**
 * Buyurtmalar nazorat jurnali. IP/qurilma faqat shu yerda ko'rinadi —
 * buyurtma tafsiloti hamma rolga ochiq, shuning uchun u yerda berilmaydi.
 */
export default function OrdersAuditScreen() {
  const { t } = useTranslation();
  const { orderStatus } = useLabels();
  const { formatDateTime } = useFormatDate();

  return (
    <AuditListScreen<OrderActivityAuditRow>
      title={t('auditHub.orders.title')}
      subtitle={t('auditHub.orders.description')}
      url="/audit/orders"
      queryKey={['audit', 'orders']}
      mapRow={(row) => {
        const log = toActivityLog(row);
        // Ilgari bu yerda xom kod chiqardi («payment_handover_confirmed»).
        const title = describeOrderActivity(log, t, orderStatus);
        return {
          id: row.id,
          title,
          tone: 'info' as const,
          actor: row.performedByName,
          actorRole: row.performedByRole,
          // Buyum ID sarlavha yonidagi nishonga qo'shiladi — «Izoh»
          // yorlig'i ostida turishi chalkash edi.
          badge: row.orderNumber
            ? `#${row.orderNumber}${row.shortId ? ` · ${row.shortId}` : ''}`
            : (row.shortId ?? undefined),
          note: null,
          createdAt: row.createdAt,
          details: buildOrderAuditDetailLines(log, t, orderStatus, formatDateTime)
            // Birinchi qator sarlavhaning o'zi — mobilda takrorlanmasin.
            .filter((line) => line.text !== title)
            .map((line, index) => ({
              key: `${line.key}-${index}`,
              icon: line.icon,
              text: line.text,
              change: line.change,
            })),
          meta: row.ipAddress
            ? `${t('security.audit.colIp')}: ${row.ipAddress}`
            : null,
        };
      }}
    />
  );
}
