import type { OrderActivityLog } from '@/modules/orders';
import { formatMoney, formatSqMeterLabel } from '@/lib/utils';
import { formatWaiverReason } from '@/lib/waiver-types';
import { formatShortId } from '@/modules/orders/utils/short-id';

type StatusLabels = Record<string, string>;
type RoleLabels = Record<string, string>;
type TranslateFn = (key: string, params?: Record<string, string | number>) => string;

function statusLabel(labels: StatusLabels, value: string | null | undefined) {
  if (!value) return '—';
  return labels[value] ?? value;
}

function methodLabel(t: TranslateFn, method: unknown): string {
  if (!method) return '—';
  const code = String(method);
  const label = t(`payment.${code}`);
  // t() bo'sh kalitni topmasa kalitni o'zini qaytaradi — shunda xom kodni ko'rsatamiz
  return label === `payment.${code}` ? code : label;
}

export function formatCorrectionSnapshot(
  snapshot: Record<string, unknown> | null | undefined,
): string {
  if (!snapshot) return '—';
  const parts: string[] = [];
  const dims = formatSqMeterLabel({
    width: snapshot.width as string | number | null | undefined,
    length: snapshot.length as string | number | null | undefined,
    area: snapshot.area as string | number | null | undefined,
  });
  if (dims) parts.push(dims);
  if (snapshot.quantity != null) {
    parts.push(`${snapshot.quantity} dona`);
  }
  if (snapshot.unitPrice != null) {
    parts.push(formatMoney(String(snapshot.unitPrice)));
  }
  if (snapshot.rackNumber != null && String(snapshot.rackNumber) !== '') {
    parts.push(`javon: ${snapshot.rackNumber}`);
  }
  return parts.length ? parts.join(', ') : '—';
}

export function describeOrderActivity(
  log: OrderActivityLog,
  t: TranslateFn,
  orderStatus: StatusLabels,
): string {
  const meta = log.metadata ?? {};
  const isOnSite =
    meta.fulfillmentMode === 'on_site' ||
    'onSiteWasherId' in meta ||
    'onSiteWasherName' in meta;

  switch (log.activityType) {
    case 'order_created':
      return t('orderDetail.activity.orderCreated', {
        count: Number(meta.itemCount ?? 0),
      });
    case 'pickup_driver_assigned':
    case 'on_site_washer_assigned':
      if (isOnSite || log.activityType === 'on_site_washer_assigned') {
        if (meta.released) {
          return t('orderDetail.activity.onSiteClaimReleased');
        }
        if (!meta.onSiteWasherName) {
          return t('orderDetail.activity.onSiteWasherRemoved');
        }
        if (
          meta.previousOnSiteWasherName &&
          meta.previousOnSiteWasherId !== meta.onSiteWasherId
        ) {
          return t('orderDetail.activity.onSiteWasherReassigned', {
            from: String(meta.previousOnSiteWasherName),
            to: String(meta.onSiteWasherName),
          });
        }
        return t('orderDetail.activity.onSiteWasherAssigned', {
          name: String(meta.onSiteWasherName),
        });
      }
      if (!meta.driverName) {
        return t('orderDetail.activity.pickupDriverRemoved');
      }
      if (meta.previousDriverName && meta.previousDriverId !== meta.driverId) {
        return t('orderDetail.activity.pickupDriverReassigned', {
          from: String(meta.previousDriverName),
          to: String(meta.driverName),
        });
      }
      return t('orderDetail.activity.pickupDriverAssigned', {
        name: String(meta.driverName),
      });
    case 'delivery_driver_assigned':
      if (!meta.driverName) {
        return t('orderDetail.activity.deliveryDriverRemoved');
      }
      if (meta.previousDriverName && meta.previousDriverId !== meta.driverId) {
        return t('orderDetail.activity.deliveryDriverReassigned', {
          from: String(meta.previousDriverName),
          to: String(meta.driverName),
        });
      }
      return t('orderDetail.activity.deliveryDriverAssigned', {
        name: String(meta.driverName),
      });
    case 'customer_dropoff_confirmed':
      return t('orderDetail.activity.customerDropoffConfirmed', {
        count: Number(meta.itemCount ?? 0),
      });
    case 'customer_collected':
      return t('orderDetail.activity.customerCollected');
    case 'logistics_mode_changed': {
      const parts: string[] = [];
      const pickup = meta.pickupMode as { from?: string; to?: string } | undefined;
      const delivery = meta.deliveryMode as
        | { from?: string; to?: string }
        | undefined;
      if (pickup?.to) {
        parts.push(
          t('orderDetail.activity.pickupModeChanged', {
            to: t(
              pickup.to === 'customer'
                ? 'createOrder.logisticsMode.customerPickup'
                : 'createOrder.logisticsMode.driver',
            ),
          }),
        );
      }
      if (delivery?.to) {
        parts.push(
          t('orderDetail.activity.deliveryModeChanged', {
            to: t(
              delivery.to === 'customer'
                ? 'createOrder.logisticsMode.customerDelivery'
                : 'createOrder.logisticsMode.driver',
            ),
          }),
        );
      }
      return parts.join(' · ') || t('orderDetail.activity.logisticsModeChanged');
    }
    case 'item_status_changed':
      if (meta.isRewash) {
        return t('orderDetail.activity.itemSentForRewash', {
          shortId: formatShortId(log.shortId ?? '—'),
        });
      }
      // Legacy: qo'shilish hodisalari ilgari status o'zgarishi sifatida yozilgan
      if (meta.washerJoined || log.fromStatus === log.toStatus) {
        return t('orderDetail.activity.washerJoined', {
          shortId: formatShortId(log.shortId ?? '—'),
          name: String(meta.washerName ?? log.performedBy?.fullName ?? '—'),
        });
      }
      return t('orderDetail.activity.itemStatusChanged', {
        shortId: formatShortId(log.shortId ?? '—'),
        from: statusLabel(orderStatus, log.fromStatus),
        to: statusLabel(orderStatus, log.toStatus),
      });
    case 'washer_joined':
      if (meta.washersUpdated) {
        return t('orderDetail.activity.washersUpdated', {
          shortId: formatShortId(log.shortId ?? '—'),
          count: Number(meta.washerCount ?? 0),
        });
      }
      return t('orderDetail.activity.washerJoined', {
        shortId: formatShortId(log.shortId ?? '—'),
        name: String(meta.washerName ?? '—'),
      });
    case 'washer_join_requested':
      return t('orderDetail.activity.washerJoinRequested', {
        shortId: formatShortId(log.shortId ?? '—'),
        name: String(meta.washerName ?? '—'),
      });
    case 'washer_removed':
      return t('orderDetail.activity.washerRemoved', {
        shortId: formatShortId(log.shortId ?? '—'),
        name: String(meta.washerName ?? '—'),
      });
    case 'packager_joined':
      if (meta.packagersUpdated) {
        return t('orderDetail.activity.packagersUpdated', {
          shortId: formatShortId(log.shortId ?? '—'),
          count: Number(meta.packagerCount ?? 0),
        });
      }
      return t('orderDetail.activity.packagerJoined', {
        shortId: formatShortId(log.shortId ?? '—'),
        name: String(meta.packagerName ?? '—'),
      });
    case 'packager_join_requested':
      return t('orderDetail.activity.packagerJoinRequested', {
        shortId: formatShortId(log.shortId ?? '—'),
        name: String(meta.packagerName ?? '—'),
      });
    case 'packager_removed':
      return t('orderDetail.activity.packagerRemoved', {
        shortId: formatShortId(log.shortId ?? '—'),
        name: String(meta.packagerName ?? '—'),
      });
    case 'payment_received':
      return t('orderDetail.activity.paymentReceived', {
        amount: String(meta.amount ?? '0'),
        method: methodLabel(t, meta.paymentMethod),
      });
    case 'debt_repaid':
      return t('orderDetail.activity.debtRepaid', {
        amount: String(meta.amount ?? '0'),
        method: methodLabel(t, meta.paymentMethod),
      });
    case 'amount_waived':
      return t('orderDetail.activity.amountWaived', {
        amount: String(meta.amount ?? '0'),
        reason: formatWaiverReason(
          typeof meta.waiveType === 'string' ? meta.waiveType : null,
          typeof meta.reason === 'string' ? meta.reason : null,
          t,
        ),
      });
    case 'payment_collected_by_driver':
    case 'payment_collected_by_on_site_washer':
      return t(
        isOnSite || log.activityType === 'payment_collected_by_on_site_washer'
          ? 'orderDetail.activity.paymentCollectedByOnSite'
          : 'orderDetail.activity.paymentCollectedByDriver',
        {
          amount: String(meta.amount ?? '0'),
          method: methodLabel(t, meta.paymentMethod),
        },
      );
    case 'payment_handover_confirmed':
      return t(
        isOnSite || meta.collectedByRole === 'on_site_washer'
          ? 'orderDetail.activity.paymentHandoverConfirmedOnSite'
          : 'orderDetail.activity.paymentHandoverConfirmed',
        {
          amount: String(meta.amount ?? '0'),
          driver: String(
            meta.collectedByName ?? meta.driverName ?? '—',
          ),
        },
      );
    case 'order_closed':
      return t('orderDetail.activity.orderClosed');
    case 'order_split':
      return t('orderDetail.activity.orderSplit', {
        number: String(meta.subOrderNumber ?? '—'),
        count: Number(meta.itemCount ?? 0),
      });
    case 'order_claimed':
      return t(
        isOnSite
          ? 'orderDetail.activity.onSiteClaimed'
          : 'orderDetail.activity.orderClaimed',
      );
    case 'en_route_confirmed':
    case 'on_site_en_route':
      return t(
        isOnSite || log.activityType === 'on_site_en_route'
          ? 'orderDetail.activity.onSiteEnRoute'
          : 'orderDetail.activity.enRouteConfirmed',
      );
    case 'pickup_items_recorded':
      return t('orderDetail.activity.pickupItemsRecorded', {
        count: Number(meta.itemCount ?? 0),
      });
    case 'delivery_started':
      return t('orderDetail.activity.deliveryStarted');
    case 'delivery_completed':
    case 'on_site_completed':
      return t(
        isOnSite || log.activityType === 'on_site_completed'
          ? 'orderDetail.activity.onSiteCompleted'
          : 'orderDetail.activity.deliveryCompleted',
      );
    case 'on_site_rewash_requested':
      return t('orderDetail.activity.onSiteRewashRequested', {
        count: Number(meta.itemCount ?? 0),
      });
    case 'order_item_corrected':
      return t('orderDetail.activity.itemCorrected', {
        shortId: formatShortId(log.shortId ?? '—'),
      });
    case 'order_updated':
      return t('orderDetail.activity.orderUpdated');
    case 'order_marked_urgent': {
      const reason =
        typeof meta.note === 'string' && meta.note.trim()
          ? t('orderDetail.activity.urgentReason', {
              reason: meta.note.trim(),
            })
          : '';
      return t('orderDetail.activity.markedUrgent', { reason });
    }
    case 'order_urgent_cleared':
      return t('orderDetail.activity.urgentCleared');
    case 'order_type_changed': {
      const to = (meta.changes as { orderType?: { to?: string } } | undefined)
        ?.orderType?.to;
      return to === 'express'
        ? t('orderDetail.activity.orderTypeExpress')
        : t('orderDetail.activity.orderTypeStandard');
    }
    case 'promise_recalculated':
      return t('orderDetail.activity.promiseRecalculated');
    // Eski yozuvlar (tur va shoshilinch bitta maydonda bo'lgan davr).
    case 'priority_changed':
      return t('orderDetail.activity.priorityChangedLegacy');
    case 'order_items_added':
      if (meta.isRewash) {
        return t('orderDetail.activity.onSiteRewashStarted', {
          count: Number(meta.itemCount ?? 0),
        });
      }
      return t(
        isOnSite
          ? 'orderDetail.activity.onSiteItemsAdded'
          : 'orderDetail.activity.orderItemsAdded',
        {
          count: Number(meta.itemCount ?? 0),
        },
      );
    case 'order_item_removed':
      return t('orderDetail.activity.orderItemRemoved', {
        shortId: formatShortId(log.shortId ?? '—'),
      });
    case 'storage_requested':
      return t('orderDetail.activity.storageRequested');
    case 'returned_from_delivery':
      return t('orderDetail.activity.returnedFromDelivery');
    case 'storage_confirmed':
      return t('orderDetail.activity.storageConfirmed', {
        location: String(meta.warehouseLocation ?? '—'),
      });
    case 'storage_updated':
      return t('orderDetail.activity.storageUpdated');
    case 'retrieved_from_storage':
      return t('orderDetail.activity.retrievedFromStorage');
    case 'order_cancelled': {
      const category = meta.category ? String(meta.category) : null;
      const fromStatus = meta.fromStatus ? String(meta.fromStatus) : null;
      const reason = meta.reason ? String(meta.reason) : null;
      const categoryLabel = category
        ? (() => {
            const key = `cancelReasonCategories.${category}`;
            const label = t(key);
            return label === key ? category : label;
          })()
        : null;
      return t('orderDetail.activity.orderCancelled', {
        fromStatus: fromStatus
          ? t('orderDetail.activity.orderCancelledFrom', {
              status: statusLabel(orderStatus, fromStatus),
            })
          : '',
        category: categoryLabel
          ? t('orderDetail.activity.orderCancelledCategory', {
              category: categoryLabel,
            })
          : '',
        reason: reason
          ? t('orderDetail.activity.orderCancelledNote', { reason })
          : !category && !fromStatus
            ? t('orderDetail.activity.orderCancelledNote', {
                reason: String(meta.reason ?? '—'),
              })
            : '',
      });
    }
    case 'returned_for_rewash':
      return t('orderDetail.activity.returnedForRewash');
    case 'intake_pending':
      return t('orderDetail.activity.intakePending');
    case 'intake_confirmed':
      return t('orderDetail.activity.intakeConfirmed');
    case 'order_status_changed':
      if (meta.undo === true) {
        if (meta.undoKind === 'on_site_en_route') {
          return t('orderDetail.activity.onSiteEnRouteUndone');
        }
        if (meta.undoKind === 'on_site_start_work') {
          return t('orderDetail.activity.onSiteStartWorkUndone');
        }
        if (meta.undoKind === 'pickup_in_van') {
          return t('orderDetail.activity.pickupInVanUndone');
        }
      }
      if (meta.inVan === true) {
        return t('orderDetail.activity.pickupInVan');
      }
      return t('orderDetail.activity.orderStatusChanged', {
        from: statusLabel(orderStatus, log.fromStatus),
        to: statusLabel(orderStatus, log.toStatus),
      });
    default:
      return log.activityType;
  }
}

export function formatPerformer(
  log: OrderActivityLog,
  t: TranslateFn,
  roles: RoleLabels,
): string {
  const name = log.performedBy?.fullName;
  const role = log.performedByRole ? roles[log.performedByRole] : null;

  if (name && role) {
    return t('orderDetail.activity.performer', { name, role });
  }
  if (name) return name;
  if (role) return role;
  return t('orderDetail.activity.system');
}
