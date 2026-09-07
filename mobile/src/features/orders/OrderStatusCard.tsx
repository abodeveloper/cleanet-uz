import { AlertTriangle, CalendarClock, CheckCircle2, ChevronRight, Zap } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import type { OrderDetail } from '@/modules/orders';
import { resolveOrderDeadline } from '@/modules/orders/utils/deadline-urgency';
import { Badge, ProgressBar, Text } from '~/components/ui';
import { useOrderStatusLabel, useTranslation } from '~/i18n';
import { resolveIntakeIntent } from '~/lib/intake-intent';
import {
  ON_SITE_ORDER_STATUS_FLOW,
  ORDER_STATUS_FLOW,
  resolveOnSiteStepperStatus,
} from '~/lib/order-status-flow';
import { useThemeColors } from '~/theme/ThemeProvider';

/** Eshikda to'xtagan holatlar — oqim qadami emas, ushlab turish. */
const HOLD_STATUSES = ['pending_intake', 'pending_storage', 'in_storage'];

/**
 * Buyurtma holati — sahifaning birinchi bloki.
 *
 * Web'da 10 qadamli gorizontal stepper bor; telefonda o'sha nuqtalar
 * yorliqsiz qolib, hech nima aytmaydi va tepadagi holat pillasini
 * takrorlaydi. Shuning uchun mobil variant boshqa savolga javob beradi:
 * **hozir nima bo'lyapti va keyin nima bo'ladi** — nomi, jarayon chizig'i
 * va keyingi qadam. Bosilsa holatlar lug'ati ochiladi.
 */
export function OrderStatusCard({
  order,
  onExplain,
}: {
  order: OrderDetail;
  /** Holatlar lug'atini ochish. */
  onExplain: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const statusLabel = useOrderStatusLabel();

  const isOnSite = order.fulfillmentMode === 'on_site';
  const flow: readonly string[] = isOnSite
    ? ON_SITE_ORDER_STATUS_FLOW
    : ORDER_STATUS_FLOW;

  const isHold = !isOnSite && HOLD_STATUSES.includes(order.status);
  const effective = isOnSite
    ? resolveOnSiteStepperStatus(order.status)
    : resolveHoldStep(
        order.status,
        order.intakeReason,
        order.intakeDisposition,
      );
  const index = flow.indexOf(effective);
  const done = index >= flow.length - 1;
  const progress = index === -1 ? 0 : (index + 1) / flow.length;

  const nextStep = index >= 0 && !done ? flow[index + 1] : null;
  const holdNote = isHold ? holdDescription(order, t) : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('statusGlossary.orders.title')}
      onPress={onExplain}
      className="gap-2.5 rounded-2xl border border-border bg-card p-4 active:opacity-90"
    >
      <View className="flex-row items-center gap-2">
        <View
          style={{
            backgroundColor: isHold
              ? colors.warning
              : done
                ? colors.success
                : colors.primary,
          }}
          className="h-2.5 w-2.5 rounded-full"
        />
        {/* Uzun holat nomi qirqilmasin — pillalar yoniga sig'masa ko'chadi. */}
        <Text variant="subheading" className="flex-1" numberOfLines={2}>
          {statusLabel(order.status, order.fulfillmentMode)}
        </Text>
        {/* Shoshilinch va tezkor MUSTAQIL — ikkalasi ham bo'lishi mumkin. */}
        {order.isUrgent && order.status !== 'cancelled' ? (
          <Badge
            label={
              order.urgentReason?.trim()
                ? `${t('orderUrgent.badge')}: ${order.urgentReason.trim()}`
                : t('orderUrgent.badge')
            }
            tone="destructive"
            icon={AlertTriangle}
          />
        ) : null}
        {order.orderType === 'express' && order.status !== 'cancelled' ? (
          <Badge label={t('orderType.express')} tone="warning" icon={Zap} />
        ) : null}
        {(() => {
          const { urgency, source, closedOutcome } = resolveOrderDeadline(order);
          if (closedOutcome === 'on_time' || closedOutcome === 'late') {
            const late = closedOutcome === 'late';
            const label = late
              ? source === 'delivery'
                ? t('orderDeadline.lateDelivery')
                : t('orderDeadline.latePromise')
              : source === 'delivery'
                ? t('orderDeadline.onTimeDelivery')
                : t('orderDeadline.onTimePromise');
            return (
              <Badge
                label={label}
                tone={late ? 'destructive' : 'success'}
                icon={late ? AlertTriangle : CheckCircle2}
              />
            );
          }
          if (urgency === 'overdue') {
            // `visit` — joyida yuvish: «topshirish» emas, TASHRIF vaqti
            // (va u faqat yuvuvchi yetib bormaguncha ko'rsatiladi).
            const label =
              source === 'visit'
                ? t('orderDeadline.overdueVisit')
                : source === 'promise'
                  ? t('orderDeadline.overduePromise')
                  : source === 'delivery'
                    ? t('orderDeadline.overdueDelivery')
                    : t('orderDeadline.overdue');
            return (
              <Badge
                label={label}
                tone="destructive"
                icon={AlertTriangle}
              />
            );
          }
          if (urgency === 'today') {
            const label =
              source === 'visit'
                ? t('orderDeadline.todayVisit')
                : source === 'promise'
                  ? t('orderDeadline.todayPromise')
                  : source === 'delivery'
                    ? t('orderDeadline.todayDelivery')
                    : t('orderDeadline.today');
            return (
              <Badge
                label={label}
                tone="warning"
                icon={CalendarClock}
              />
            );
          }
          return null;
        })()}
        <Badge
          label={
            isOnSite
              ? t('fulfillmentMode.short.on_site')
              : t('fulfillmentMode.short.workshop')
          }
          tone="info"
        />
        <ChevronRight size={16} color={colors.mutedForeground} />
      </View>

      {index >= 0 ? (
        <ProgressBar
          value={progress}
          tone={isHold ? 'warning' : done ? 'success' : 'primary'}
        />
      ) : null}

      {/* Ushlab turilgan bo'lsa — nega; aks holda keyin nima bo'lishi. */}
      {holdNote ? (
        <Text variant="caption" tone="warning">
          {holdNote}
        </Text>
      ) : nextStep ? (
        <Text variant="caption" tone="muted">
          {index + 1}/{flow.length} ·{' '}
          {t('orderDetail.nextStep', {
            step: statusLabel(nextStep, order.fulfillmentMode),
          })}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** Ushlab turilgan holat oqimning qaysi qadamiga to'g'ri kelishi (web bilan bir xil). */
function resolveHoldStep(
  status: string,
  intakeReason?: string | null,
  intakeDisposition?: string | null,
): string {
  if (status === 'pending_intake') {
    const intent = resolveIntakeIntent(intakeReason, intakeDisposition);
    return intent === 'pickup' ? 'queued' : 'out_for_delivery';
  }
  if (status === 'pending_storage' || status === 'in_storage') {
    return 'ready_for_delivery';
  }
  return status;
}

/** Nega to'xtab turibdi — sexga qabulda sabab bo'yicha aniq matn. */
function holdDescription(
  order: OrderDetail,
  t: (key: string) => string,
): string {
  if (order.status === 'pending_intake') {
    const intent =
      resolveIntakeIntent(order.intakeReason, order.intakeDisposition) ??
      'pickup';
    return t(`statusGlossary.intake.${intent}`);
  }
  return t(`statusGlossary.order.${order.status}`);
}
