import { withPayName } from '@/modules/payments/utils/pay-name';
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

/**
 * Jurnaldagi summa — HAR DOIM formatlangan.
 * `metadata.amount` bazadan «150000.00» ko'rinishida keladi; xom holda
 * ko'rsatilsa tarixda «To'lov qabul qilindi: 150000.00» chiqadi.
 */
function moneyLabel(value: unknown): string {
  if (value == null || value === '') return formatMoney(0);
  return formatMoney(String(value));
}

/**
 * Ixtiyoriy qism: ma'lumot bo'lmasa butunlay tushib qoladi.
 * Shu sababli har bir kombinatsiya uchun alohida kalit kerak emas.
 */
function segment(
  t: TranslateFn,
  key: string,
  value: unknown,
  param = 'value',
): string {
  if (value == null || String(value).trim() === '') return '';
  return t(key, { [param]: String(value).trim() });
}

export function formatCorrectionSnapshot(
  snapshot: Record<string, unknown> | null | undefined,
  t?: TranslateFn,
): string {
  if (!snapshot) return '—';
  // `t` berilmasa o'zbekcha zaxira — bu funksiya eski chaqiruvlarda ham
  // ishlashi kerak, lekin ekranda til aralashib ketmasin.
  const tr: TranslateFn = t ?? ((key) => key);
  const parts: string[] = [];
  const dims = formatSqMeterLabel({
    width: snapshot.width as string | number | null | undefined,
    length: snapshot.length as string | number | null | undefined,
    area: snapshot.area as string | number | null | undefined,
  });
  if (dims) parts.push(dims);
  if (snapshot.quantity != null) {
    parts.push(
      tr('orderDetail.activity.correctionQuantity', {
        count: Number(snapshot.quantity),
      }),
    );
  }
  if (snapshot.unitPrice != null) {
    parts.push(formatMoney(String(snapshot.unitPrice)));
  }
  if (snapshot.rackNumber != null && String(snapshot.rackNumber) !== '') {
    parts.push(
      tr('orderDetail.activity.correctionRack', {
        rack: String(snapshot.rackNumber),
      }),
    );
  }
  return parts.length ? parts.join(', ') : '—';
}

export function describeOrderActivity(
  log: OrderActivityLog,
  t: TranslateFn,
  orderStatus: StatusLabels,
): string {
  const meta = log.metadata ?? {};
  // Jurnal o'sha paytdagi tizim nomi bilan qoladi, korxona keyin almashtirsa ham.
  const tp: typeof t = (key, params) => withPayName(t(key, params), meta.paymentMethod);
  const isOnSite =
    meta.fulfillmentMode === 'on_site' ||
    'onSiteWasherId' in meta ||
    'onSiteWasherName' in meta;

  switch (log.activityType) {
    case 'order_created': {
      // Haydovchi olib keladigan buyurtmada buyum qabulda kiritiladi, ya'ni
      // yaratishda 0 bo'lishi ODATIY hol — «0 ta buyum» deb yozish xato
      // taassurot beradi. Son faqat haqiqatan kiritilgan bo'lsa yoziladi.
      const count = Number(meta.itemCount ?? 0);
      return count > 0
        ? t('orderDetail.activity.orderCreated', { count })
        : t('orderDetail.activity.orderCreatedEmpty');
    }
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
      return parts.join(', ') || t('orderDetail.activity.logisticsModeChanged');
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
        amount: moneyLabel(meta.amount),
        method: methodLabel(t, meta.paymentMethod),
      });
    case 'debt_repaid':
      return t('orderDetail.activity.debtRepaid', {
        amount: moneyLabel(meta.amount),
        method: methodLabel(t, meta.paymentMethod),
      });
    case 'payment_refunded':
      return t(
        meta.partial
          ? 'orderDetail.activity.paymentRefundedPartial'
          : 'orderDetail.activity.paymentRefunded',
        {
          amount: moneyLabel(meta.amount),
          method: methodLabel(t, meta.paymentMethod),
          reason: segment(t, 'orderDetail.activity.reasonNote', meta.reason, 'reason'),
        },
      );
    case 'amount_waived':
      return t('orderDetail.activity.amountWaived', {
        amount: moneyLabel(meta.amount),
        reason: formatWaiverReason(
          typeof meta.waiveType === 'string' ? meta.waiveType : null,
          typeof meta.reason === 'string' ? meta.reason : null,
          t,
        ),
      });
    case 'waiver_requested':
      return t('orderDetail.activity.waiverRequested', {
        amount: moneyLabel(meta.amount),
        reason: formatWaiverReason(
          typeof meta.waiveType === 'string' ? meta.waiveType : null,
          typeof meta.reason === 'string' ? meta.reason : null,
          t,
        ),
      });
    case 'waiver_approved':
      return t('orderDetail.activity.waiverApproved', {
        amount: moneyLabel(meta.amount),
        reason: segment(t, 'orderDetail.activity.reasonNote', meta.reason, 'reason'),
      });
    case 'waiver_rejected':
      // Rad etish — pul xodim hisobiga yoziladi, shuning uchun sabab muhim.
      return t('orderDetail.activity.waiverRejected', {
        amount: moneyLabel(meta.amount),
        reason: segment(
          t,
          'orderDetail.activity.reasonNote',
          meta.rejectReason,
          'reason',
        ),
      });
    case 'staff_liability_created':
      return t('orderDetail.activity.staffLiabilityCreated', {
        amount: moneyLabel(meta.amount),
      });
    case 'staff_liability_settled':
      return t('orderDetail.activity.staffLiabilitySettled', {
        amount: moneyLabel(meta.amount),
        method: (() => {
          const code = meta.method ? String(meta.method) : null;
          if (!code) return '—';
          const key = `orderDetail.activity.liabilityMethod.${code}`;
          const label = t(key);
          return label === key ? code : label;
        })(),
      });
    case 'payment_collected_by_driver':
    case 'payment_collected_by_on_site_washer':
      if (meta.fittedToCash === true && meta.onlineClick) {
        // Naqd olingach havola qoldiqqa moslandi: kamaytirildi yoki
        // (qoldiq qolmagani uchun) yopildi.
        return meta.cancelled === true
          ? tp('orderDetail.activity.onlineLinkClosedByCash', {
              amount: moneyLabel(meta.amount),
            })
          : tp('orderDetail.activity.onlineLinkShrunkByCash', {
              from: moneyLabel(meta.oldAmount),
              amount: moneyLabel(meta.amount),
            });
      }
      if (meta.fittedToBalance === true && meta.onlineClick) {
        // Narx o'zgargani uchun havola qoldiqqa kamaytirildi (tizim).
        return tp('orderDetail.activity.onlineLinkShrunkToBalance', {
          from: moneyLabel(meta.oldAmount),
          amount: moneyLabel(meta.amount),
        });
      }
      if (meta.cancelled === true && meta.onlineClick) {
        // «Bitta havola» qoidasi: yangisi bilan almashtirildi yoki buyurtma
        // yopilgani uchun yopildi — sababi bilan, umumiy «bekor» emas.
        if (meta.replaced === true) {
          return tp('orderDetail.activity.onlineLinkReplaced', {
            amount: moneyLabel(meta.amount),
          });
        }
        if (meta.orderClosed === true || meta.closedAsDebt === true) {
          return tp('orderDetail.activity.onlineLinkClosedWithOrder', {
            amount: moneyLabel(meta.amount),
          });
        }
      }
      if (meta.cancelled === true) {
        if (meta.notPayable === true && meta.onlineClick) {
          // Havola keraksiz bo'lib qolgani uchun yopildi (naqd olingan,
          // buyurtma to'langan yoki bekor) — mijoz eski havolani to'lab
          // ortiqcha pul bermasin.
          return tp('orderDetail.activity.onlineLinkNotPayable', {
            amount: moneyLabel(meta.amount),
          });
        }
        if (meta.expired === true && meta.onlineClick) {
          return tp(
            meta.advance
              ? 'orderDetail.activity.onlineAdvanceExpired'
              : 'orderDetail.activity.onlinePaymentExpired',
            { amount: moneyLabel(meta.amount) },
          );
        }
        return tp(
          meta.onlineClick
            ? 'orderDetail.activity.onlineAdvanceCancelled'
            : meta.advance
              ? 'orderDetail.activity.advanceCancelled'
              : 'orderDetail.activity.paymentCancelled',
          {
            amount: moneyLabel(meta.amount),
          },
        );
      }
      if (meta.edited === true) {
        return tp(
          meta.onlineClick && meta.advance
            ? 'orderDetail.activity.onlineAdvanceEdited'
            : meta.advance
              ? 'orderDetail.activity.advanceEdited'
              : 'orderDetail.activity.paymentEdited',
          {
            amount: moneyLabel(meta.amount),
            method: methodLabel(t, meta.paymentMethod),
          },
        );
      }
      if (meta.onlineLinkCreated === true) {
        return tp('orderDetail.activity.onlineAdvanceCreated', {
          amount: moneyLabel(meta.amount),
        });
      }
      return tp(
        isOnSite || log.activityType === 'payment_collected_by_on_site_washer'
          ? 'orderDetail.activity.paymentCollectedByOnSite'
          : 'orderDetail.activity.paymentCollectedByDriver',
        {
          amount: moneyLabel(meta.amount),
          method: methodLabel(t, meta.paymentMethod),
        },
      );
    case 'payment_handover_confirmed':
      return (
        t(
          isOnSite || meta.collectedByRole === 'on_site_washer'
            ? 'orderDetail.activity.paymentHandoverConfirmedOnSite'
            : 'orderDetail.activity.paymentHandoverConfirmed',
          {
            amount: moneyLabel(meta.amount),
            driver: String(
              meta.collectedByName ?? meta.driverName ?? '—',
            ),
          },
        ) +
        // Qisman qabul: nega kam — nizoda dalil.
        segment(t, 'orderDetail.activity.reasonNote', meta.partial ? meta.reason : null, 'reason')
      );
    case 'payment_handover_rejected':
      // Nizoda eng muhim raqam — QANCHA yetmagani, kim topshirgani bilan.
      return t('orderDetail.activity.paymentHandoverRejected', {
        amount: moneyLabel(meta.shortfall ?? meta.amount),
        name: String(meta.collectedByName ?? meta.driverName ?? '—'),
        reason: segment(t, 'orderDetail.activity.reasonNote', meta.reason, 'reason'),
      });
    case 'order_closed':
      return t('orderDetail.activity.orderClosed');
    case 'customer_rated':
      // Mijoz botda baho qo'ydi — past bahoda izoh bilan.
      return (
        t('orderDetail.activity.customerRated', {
          rating: String(meta.rating ?? '—'),
        }) +
        segment(t, 'orderDetail.activity.customerRatedComment', meta.comment, 'comment')
      );
    case 'order_split':
      return (
        t('orderDetail.activity.orderSplit', {
          number: String(meta.subOrderNumber ?? '—'),
          count: Number(meta.itemCount ?? 0),
        }) +
        segment(
          t,
          'orderDetail.activity.orderSplitPaid',
          meta.movedPaid == null ? null : moneyLabel(meta.movedPaid),
          'amount',
        )
      );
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
    case 'driver_arrived': {
      // Joydan (tizim) yoki haydovchining «Yetib keldim» tugmasidan: qaysi
      // bosqich, qanday aniqlangan va mijoz nuqtasidan qancha masofada.
      const leg = meta.leg === 'delivery' ? 'Delivery' : 'Pickup';
      return (
        t(`orderDetail.activity.driverArrived${leg}`) +
        (meta.source === 'button'
          ? t('orderDetail.activity.driverArrivedButton')
          : '') +
        segment(t, 'orderDetail.activity.driverArrivedDistance', meta.distanceM)
      );
    }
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
      if (log.shortId && meta.changes && 'dryingLocation' in (meta.changes as object)) {
        // Qayerdan qayerga — ostidagi o'zgarish qatorida (`buildChangeLines`).
        return t('orderDetail.activity.dryingPlace', { shortId: formatShortId(log.shortId) });
      }
      if (
        log.shortId &&
        meta.changes &&
        ('intakeLocation' in (meta.changes as object) || 'rackNumber' in (meta.changes as object))
      ) {
        return t('orderDetail.activity.itemPlace', { shortId: formatShortId(log.shortId) });
      }
      if (log.shortId && meta.changes && 'dryReadyAt' in (meta.changes as object)) {
        return t('orderDetail.activity.dryingTime', { shortId: formatShortId(log.shortId) });
      }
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
    // Buyum oqimdan chiqishi — tarixda eng ko'p savol tug'diradigan yozuv,
    // shuning uchun BOSQICH va SABAB matnda turadi, metadatada emas.
    case 'order_item_cancelled':
      // «Yo'qolgan» dan bekor qilish — «bunday buyum umuman bo'lmagan»
      // degani. «bosqich: Yo'qolgan» deb yozish buni yashirib qo'yardi.
      if (log.fromStatus === 'lost') {
        return t('orderDetail.activity.orderItemCancelledFromLost', {
          shortId: formatShortId(log.shortId ?? '—'),
          reason: segment(
            t,
            'orderDetail.activity.reasonNote',
            meta.reason,
            'reason',
          ),
        });
      }
      return t('orderDetail.activity.orderItemCancelled', {
        shortId: formatShortId(log.shortId ?? '—'),
        stage: segment(
          t,
          'orderDetail.activity.stageNote',
          log.fromStatus ? statusLabel(orderStatus, log.fromStatus) : null,
          'status',
        ),
        reason: segment(t, 'orderDetail.activity.reasonNote', meta.reason, 'reason'),
      });
    case 'order_item_lost':
      return t('orderDetail.activity.orderItemLost', {
        shortId: formatShortId(log.shortId ?? '—'),
        stage: segment(
          t,
          'orderDetail.activity.lastSeenNote',
          meta.lostFromStatus
            ? statusLabel(orderStatus, String(meta.lostFromStatus))
            : null,
          'status',
        ),
        reason: segment(t, 'orderDetail.activity.reasonNote', meta.reason, 'reason'),
      });
    case 'order_item_found':
      return t('orderDetail.activity.orderItemFound', {
        shortId: formatShortId(log.shortId ?? '—'),
        status: statusLabel(
          orderStatus,
          (meta.restoredTo as string | undefined) ?? log.toStatus,
        ),
      });
    case 'order_item_not_arrived':
      return t('orderDetail.activity.orderItemNotArrived', {
        shortId: formatShortId(log.shortId ?? '—'),
        note: segment(t, 'orderDetail.activity.reasonNote', meta.note, 'reason'),
      });
    // Yo'qotish ISHI — qaror o'qi. Buyum bosqichi emas, shuning uchun
    // matnda natija va xulosa turadi.
    case 'loss_case_resolved':
      return t('orderDetail.activity.lossCaseResolved', {
        shortId: formatShortId(log.shortId ?? '—'),
        outcome: meta.outcome
          ? (t(`losses.outcome.${String(meta.outcome)}`) as string)
          : '—',
        conclusion: segment(
          t,
          'orderDetail.activity.conclusionNote',
          meta.conclusion,
          'conclusion',
        ),
      });
    case 'loss_case_reopened':
      return t('orderDetail.activity.lossCaseReopened', {
        shortId: formatShortId(log.shortId ?? '—'),
        reason: segment(
          t,
          'orderDetail.activity.reasonNote',
          meta.reason,
          'reason',
        ),
        previous: segment(
          t,
          'orderDetail.activity.previousOutcomeNote',
          meta.previousOutcome
            ? (() => {
                const key = `losses.outcome.${String(meta.previousOutcome)}`;
                const label = t(key);
                return label === key
                  ? String(meta.previousOutcome)
                  : label;
              })()
            : null,
          'outcome',
        ),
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
    case 'item_work':
      return t(`orderDetail.activity.itemWork.${meta.step === 'start' || meta.step === 'undo' ? meta.step : 'done'}`, {
        work: String(meta.work ?? ''),
        shortId: log.shortId ?? '',
      });
    case 'rewash_charged': {
      // Qayta yuvish uchun xodimlardan ushlangan jami (jarima + ish haqi).
      const rows = Array.isArray(meta.workers)
        ? (meta.workers as { penalty?: number; payBack?: number }[])
        : [];
      const total = rows.reduce((s, r) => s + (Number(r.penalty) || 0) + (Number(r.payBack) || 0), 0);
      const penalty = rows.reduce((s, r) => s + (Number(r.penalty) || 0), 0);
      // Jarimasiz: faqat shu ish uchun yozilgan haq qaytadi — «ushlandi» jarimaga o'xshardi.
      if (total > 0 && penalty === 0) {
        return t('orderDetail.activity.rewashPayReturned', { amount: moneyLabel(total), count: rows.length });
      }
      return total > 0
        ? t('orderDetail.activity.rewashCharged', { amount: moneyLabel(total), count: rows.length })
        : t('orderDetail.activity.rewashChargedNone');
    }
    case 'intake_pending':
      return t('orderDetail.activity.intakePending');
    case 'intake_confirmed':
      return t('orderDetail.activity.intakeConfirmed');
    case 'dispatch_confirmed':
      return t('orderDetail.activity.dispatchConfirmed');
    case 'dispatch_staff_handed':
      return t('orderDetail.activity.dispatchStaffHanded');
    case 'dispatch_driver_received':
      return t('orderDetail.activity.dispatchDriverReceived');
    case 'dispatch_undone':
      return t('orderDetail.activity.dispatchUndone');
    case 'return_handover_undone':
      return t('orderDetail.activity.returnHandoverUndone');
    case 'pickup_handover_undone':
      return t('orderDetail.activity.pickupHandoverUndone');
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
    default: {
      // Zaxira: yangi hodisa turi uchun batafsil matn yozilmagan bo'lsa ham
      // ekranda xom kalit («order_item_lost») chiqmasin — jurnaldagi qisqa
      // nom ishlatiladi.
      const key = `auditHub.orders.activity.${log.activityType}`;
      const label = t(key);
      return label === key ? log.activityType : label;
    }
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
