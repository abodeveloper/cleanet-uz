import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  Banknote,
  Hash,
  MapPin,
  Package,
  StickyNote,
  Tags,
  Truck,
  UserRound,
  Wallet,
} from 'lucide-react';
import type { OrderActivityLog } from '@/modules/orders';
import { formatMoney } from '@/lib/utils';
import { formatWaiverReason } from '@/lib/waiver-types';
import { describeOrderActivity } from '@/modules/orders/utils/order-activity';
import { buildChangeLines } from '@/modules/orders/utils/order-changes';
import { formatShortId } from '@/modules/orders/utils/short-id';

type StatusLabels = Record<string, string>;
type TranslateFn = (key: string, params?: Record<string, string | number>) => string;

export type OrderAuditDetailLine = {
  key: string;
  icon: LucideIcon;
  text: string;
  muted?: boolean;
  change?: { from: string; to: string };
};

function statusLabel(labels: StatusLabels, value: string | null | undefined) {
  if (!value) return '—';
  return labels[value] ?? value;
}

function methodLabel(t: TranslateFn, method: unknown): string {
  if (!method) return '—';
  const code = String(method);
  const label = t(`payment.${code}`);
  return label === `payment.${code}` ? code : label;
}

function moneyText(value: unknown): string | null {
  if (value == null || value === '') return null;
  return formatMoney(String(value));
}

/**
 * Buyurtma auditi «Tafsilot» ustuni: ikonkali qatorlar.
 */
export function buildOrderAuditDetailLines(
  log: OrderActivityLog,
  t: TranslateFn,
  orderStatus: StatusLabels,
  formatDateTime: (iso: string) => string = (iso) => iso,
): OrderAuditDetailLine[] {
  const meta = log.metadata ?? {};
  const type = log.activityType;
  const lines: OrderAuditDetailLine[] = [];

  const add = (line: OrderAuditDetailLine) => lines.push(line);
  const primaryText = () => describeOrderActivity(log, t, orderStatus);

  switch (type) {
    case 'item_status_changed': {
      if (log.shortId) {
        add({ key: 'shortId', icon: Hash, text: formatShortId(log.shortId), muted: true });
      }
      add({
        key: 'status',
        icon: ArrowLeftRight,
        text: '',
        change: {
          from: statusLabel(
            orderStatus,
            log.fromStatus ?? (meta.from != null ? String(meta.from) : null),
          ),
          to: statusLabel(
            orderStatus,
            log.toStatus ?? (meta.to != null ? String(meta.to) : null),
          ),
        },
      });
      break;
    }

    case 'payment_received':
    case 'debt_repaid':
    case 'payment_refunded':
    case 'amount_waived':
    case 'payment_collected_by_driver':
    case 'payment_handover_confirmed': {
      const amount = moneyText(meta.amount);
      if (amount) add({ key: 'amount', icon: Banknote, text: amount });
      if (meta.method || meta.paymentMethod) {
        add({
          key: 'method',
          icon: Wallet,
          text: methodLabel(t, meta.method ?? meta.paymentMethod),
          muted: true,
        });
      }
      if (meta.reason || (type === 'amount_waived' && meta.waiveType)) {
        add({
          key: 'reason',
          icon: StickyNote,
          text:
            type === 'amount_waived'
              ? formatWaiverReason(
                  typeof meta.waiveType === 'string' ? meta.waiveType : null,
                  typeof meta.reason === 'string' ? meta.reason : null,
                  t,
                )
              : String(meta.reason),
          muted: true,
        });
      }
      if (meta.driver || meta.driverName) {
        add({
          key: 'driver',
          icon: Truck,
          text: String(meta.driver ?? meta.driverName),
          muted: true,
        });
      }
      if (lines.length === 0) {
        add({ key: 'primary', icon: Banknote, text: primaryText() });
      }
      break;
    }

    case 'pickup_driver_assigned':
    case 'delivery_driver_assigned': {
      if (
        meta.previousDriverName &&
        meta.driverName &&
        meta.previousDriverId !== meta.driverId
      ) {
        add({
          key: 'driver',
          icon: Truck,
          text: '',
          change: {
            from: String(meta.previousDriverName),
            to: String(meta.driverName),
          },
        });
      } else if (meta.driverName) {
        add({ key: 'driver', icon: Truck, text: String(meta.driverName) });
      } else {
        add({ key: 'primary', icon: Truck, text: primaryText() });
      }
      break;
    }

    case 'washer_joined':
    case 'washer_join_requested':
    case 'washer_removed':
    case 'packager_joined':
    case 'packager_join_requested':
    case 'packager_removed': {
      if (log.shortId) {
        add({ key: 'shortId', icon: Hash, text: formatShortId(log.shortId), muted: true });
      }
      const name = meta.name ?? meta.workerName;
      if (name) {
        add({ key: 'worker', icon: UserRound, text: String(name) });
      } else {
        add({ key: 'primary', icon: UserRound, text: primaryText() });
      }
      break;
    }

    // `storage_updated` quyida — u endi `metadata.changes` yozadi.
    case 'storage_confirmed': {
      add({ key: 'primary', icon: MapPin, text: primaryText() });
      if (meta.location) {
        add({
          key: 'location',
          icon: MapPin,
          text: String(meta.location),
          muted: true,
        });
      }
      break;
    }

    case 'logistics_mode_changed':
      add({ key: 'primary', icon: Tags, text: primaryText() });
      break;

    case 'order_item_corrected':
    case 'order_item_removed':
    case 'order_items_added':
      if (log.shortId) {
        add({ key: 'shortId', icon: Hash, text: formatShortId(log.shortId), muted: true });
      }
      add({ key: 'primary', icon: Package, text: primaryText() });
      break;

    // Yangilash hodisalari — «nimadan nimaga» qatorlari bitta shakldan
    // (metadata.changes) chiziladi.
    case 'order_updated':
    case 'order_type_changed':
    case 'order_marked_urgent':
    case 'order_urgent_cleared':
    case 'promise_recalculated':
    case 'priority_changed':
    case 'storage_updated': {
      add({ key: 'primary', icon: Package, text: primaryText() });
      for (const line of buildChangeLines(meta, t, formatDateTime)) {
        add({
          key: `change-${line.field}`,
          icon: ArrowLeftRight,
          text: line.label,
          change: { from: line.from, to: line.to },
        });
      }
      break;
    }

    default:
      add({ key: 'primary', icon: Package, text: primaryText() });
      break;
  }

  if (lines.length === 0) {
    add({ key: 'primary', icon: Package, text: primaryText() });
  }

  return lines;
}
