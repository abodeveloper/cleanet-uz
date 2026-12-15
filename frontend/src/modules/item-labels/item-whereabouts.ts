import { currentItemPhysicalLocations } from '../orders/utils/physical-locations';
import { isOrderInWarehouse } from '../orders/utils/order-physical-state';
import { resolveTerminalItem } from '../orders/utils/terminal-item';

/**
 * «Buyum HOZIR qayerda» — sarlavhadagi «Buyumni tekshirish» skaneri natijasi.
 *
 * Buyum skanerlovchining QO'LIDA — u «topmaydi», tekshiradi. Shuning uchun
 * ekranda «Tizim bo'yicha»: yozuv gilam turgan joydan farq qilsa, buyum
 * joyidan adashgani darrov ko'rinadi.
 *
 * Yorliqni skanerlagan odamning savoli bitta: «bu gilam hozir qayerda va
 * kimda?». Ilgari skaner faqat buyurtma sahifasini ochardi va javobni odam
 * holat badge'i, ombor bloki va buyum jadvalidan o'zi yig'ardi. Endi javob
 * BITTA jumla + joy + mas'ul odam, qaror shu sof funksiyada.
 *
 * Status keyingi QADAMNI aytadi, joyni emas: `ready_for_delivery` ostida
 * javon, ombor va haydovchi mashinasi bor — shuning uchun jismoniy
 * belgilarga (`workshopReleasedAt`, `storedAt`, `pickupInVanAt`) qaraladi.
 * Ombor qoidasi «Omborda» bo'limi bilan BIR XIL (`isOrderInWarehouse`).
 */

export type ItemWhereaboutsKind =
  | 'removed'
  | 'customer'
  | 'van'
  | 'handover'
  | 'workshop'
  | 'rack'
  | 'warehouse'
  | 'delivery'
  | 'delivered'
  | 'on_site';

export interface ItemWhereaboutsInput {
  itemStatus: string;
  /** Buyurtma bekor qilingan bo'lsa buyumning o'z holati eskirgan. */
  orderStatus?: string | null;
  rackNumber?: string | null;
  intakeAreaName?: string | null;
  dryingAreaName?: string | null;
  rackAreaName?: string | null;
  dryingLocation?: string | null;
  intakeLocation?: string | null;
  lostFromStatus?: string | null;
  lostReason?: string | null;
  cancelReason?: string | null;
  workerName?: string | null;
  packagerName?: string | null;
  whereabouts?: {
    fulfillmentMode?: 'workshop' | 'on_site' | null;
    pickupMode?: 'driver' | 'customer' | null;
    pickupInVanAt?: string | null;
    workshopReleasedAt?: string | null;
    storedAt?: string | null;
    warehouseLocation?: string | null;
    deliveredAt?: string | null;
    completedAt?: string | null;
    driverName?: string | null;
    deliveryDriverName?: string | null;
    onSiteWasherName?: string | null;
  } | null;
}

export interface ItemWhereabouts {
  kind: ItemWhereaboutsKind;
  /** Asosiy jumla (`itemLabels.whereabouts.place.*` yoki chiqib ketish belgisi). */
  titleKey: string;
  /** Ixtiyoriy izoh — keyingi qadam yoki sabab. */
  hintKey: string | null;
  /** Chiqib ketgan buyum sababi (matn, tarjima emas). */
  reason: string | null;
  /** Joylar: `{labelKey, value}` — ekranda yorliqli chip. */
  places: { labelKey: string; value: string }[];
  /** Buyum hozir kimning qo'lida. */
  person: { labelKey: string; name: string } | null;
  /** Vaqt qatori (masalan topshirilgan payt). */
  at: { labelKey: string; value: string } | null;
  /** `muted` — oqimdan chiqqan, lekin muammo emas (bekor qilingan). */
  tone: 'neutral' | 'muted' | 'warning' | 'danger';
}

const K = 'itemLabels.whereabouts';
const WORKSHOP = new Set(['queued', 'washing', 'washed', 'packaging']);
const FINISHED = new Set([
  'packaged',
  'pending_storage',
  'in_storage',
  'ready_for_delivery',
  'out_for_delivery',
]);

const clean = (v?: string | null) => {
  const s = v?.trim();
  return s ? s : null;
};

function base(kind: ItemWhereaboutsKind): ItemWhereabouts {
  return {
    kind,
    titleKey: `${K}.place.${kind}`,
    hintKey: null,
    reason: null,
    places: [],
    person: null,
    at: null,
    tone: 'neutral',
  };
}

function withPerson(
  view: ItemWhereabouts,
  labelKey: string,
  name?: string | null,
): ItemWhereabouts {
  const n = clean(name);
  return n ? { ...view, person: { labelKey: `${K}.person.${labelKey}`, name: n } } : view;
}

export function resolveItemWhereabouts(item: ItemWhereaboutsInput): ItemWhereabouts {
  const terminal = resolveTerminalItem(item);
  if (terminal) {
    return {
      ...base('removed'),
      titleKey: terminal.labelKey,
      hintKey: terminal.explainKey,
      reason: terminal.reason,
      tone: terminal.kind === 'cancelled' ? 'muted' : 'danger',
    };
  }

  // Buyurtma bekor qilingan: buyum holati («olib kelish kutilmoqda») endi
  // hech narsa demaydi — gilam mijozda qolgan yoki qaytarilgan.
  if (item.orderStatus === 'cancelled') {
    return { ...base('removed'), titleKey: `${K}.place.orderCancelled`, tone: 'muted' };
  }

  const w = item.whereabouts ?? {};
  const status = item.itemStatus;

  if (status === 'completed') {
    const at = w.deliveredAt ?? w.completedAt ?? null;
    return {
      ...base('delivered'),
      at: at ? { labelKey: `${K}.at.delivered`, value: at } : null,
    };
  }

  // Joyida yuvish: buyum hech qayerga ketmaydi — mijozning uyida.
  if (w.fulfillmentMode === 'on_site') {
    return withPerson(base('on_site'), 'onSiteWasher', w.onSiteWasherName);
  }

  if (status === 'pending' || status === 'in_transit') {
    if (w.pickupInVanAt) {
      return withPerson(
        { ...base('van'), hintKey: `${K}.hint.van` },
        'driver',
        w.driverName,
      );
    }
    const view = {
      ...base('customer'),
      hintKey:
        w.pickupMode === 'customer'
          ? `${K}.hint.customerBrings`
          : `${K}.hint.customerPickup`,
    };
    return w.pickupMode === 'customer' ? view : withPerson(view, 'driver', w.driverName);
  }

  if (status === 'pending_intake') {
    return { ...base('handover'), hintKey: `${K}.hint.handover` };
  }

  if (WORKSHOP.has(status)) {
    const places = currentItemPhysicalLocations(item, { itemStatus: status }).map(
      (e) => ({ labelKey: `orderDetail.physicalLocationLabels.${e.code}`, value: e.value }),
    );
    const view: ItemWhereabouts = {
      ...base('workshop'),
      titleKey: `${K}.place.workshop`,
      hintKey: `orderStatus.${status}`,
      places,
    };
    if (status === 'washing') return withPerson(view, 'washer', item.workerName);
    if (status === 'packaging') return withPerson(view, 'packager', item.packagerName);
    return view;
  }

  if (FINISHED.has(status)) {
    if (w.workshopReleasedAt) {
      return withPerson(
        { ...base('delivery'), hintKey: `${K}.hint.delivery` },
        'driver',
        w.deliveryDriverName ?? w.driverName,
      );
    }
    if (
      isOrderInWarehouse({
        storedAt: w.storedAt,
        warehouseLocation: w.warehouseLocation,
        workshopReleasedAt: w.workshopReleasedAt,
      })
    ) {
      const loc = clean(w.warehouseLocation);
      return {
        ...base('warehouse'),
        places: loc
          ? [{ labelKey: 'orderDetail.physicalLocationLabels.warehouse_location', value: loc }]
          : [],
        hintKey: status === 'ready_for_delivery' ? `${K}.hint.deliveryPlanned` : null,
      };
    }
    const rack = clean(item.rackNumber);
    return {
      ...base('rack'),
      places: rack
        ? [{ labelKey: 'orderDetail.physicalLocationLabels.packaging_rack', value: rack }]
        : [],
      hintKey:
        status === 'pending_storage'
          ? `${K}.hint.pendingStorage`
          : status === 'ready_for_delivery'
            ? `${K}.hint.deliveryPlanned`
            : null,
    };
  }

  // Noma'lum holat — taxmin qilinmaydi, faqat bosqich nomi.
  return { ...base('workshop'), titleKey: `orderStatus.${status}`, tone: 'warning' };
}
