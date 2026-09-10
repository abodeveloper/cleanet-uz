import { liveItems } from './terminal-item';

/**
 * BUYUM HOZIR QAYERDA — jarayon holatidan ALOHIDA o'q.
 *
 * `status` keyingi QADAMNI aytadi («Yetkazishga tayyor»), gilam jismonan
 * qayerda turganini esa AYTMAYDI — va aytishi ham mumkin emas: bitta
 * `ready_for_delivery` ostida uch xil jismoniy holat bor.
 *
 *  | Jismoniy holat        | status               | stored_at | workshop_released_at |
 *  |-----------------------|----------------------|-----------|----------------------|
 *  | Qadoqlash javonida    | packaged / ready_... | bo'sh     | bo'sh                |
 *  | Omborda (reja yo'q)   | in_storage           | to'lgan   | bo'sh                |
 *  | Omborda (reja bor)    | ready_for_delivery   | to'lgan   | bo'sh                |
 *  | Sexdan chiqarilgan    | ready_... / out_...  | tozalangan| to'lgan              |
 *
 * Ilgari bu o'q ekranda umuman yo'q edi: buyurtma tafsilotida faqat badge
 * turardi va omborda yotgan gilam «Yetkazishga tayyor» bo'lib ko'rinardi.
 * Ombor joyi esa hech qayerda chizilmasdi — buyum qatorlaridagi javon
 * ATAYLAB so'ndirilar (u eskirgan), o'rniga chiqishi kerak bo'lgan ombor
 * qatori esa yozilmagan edi. Natijada «buyum omborda, lekin joy
 * ko'rsatilmagan» degan holat chiqdi.
 *
 * Yangi ro'yxat/karta yozsang joyni O'ZING hisoblama — shu funksiyani
 * chaqir, aks holda uch joyda uch xil qoida paydo bo'ladi.
 */
export type OrderPhysicalPlace = 'warehouse' | 'packaging_rack' | 'released';

export interface OrderPhysicalStateInput {
  status?: string | null;
  fulfillmentMode?: string | null;
  /** Omborga jismonan qo'yilgan vaqt — ombordaligining ASOSIY belgisi. */
  storedAt?: string | null;
  warehouseLocation?: string | null;
  /** Sexdan berib yuborilgan — buyum endi odamda, tizimdagi joyda emas. */
  workshopReleasedAt?: string | null;
  deliveryScheduledAt?: string | null;
  deliveredAt?: string | null;
  completedAt?: string | null;
  items?: readonly {
    itemStatus?: string | null;
    rackNumber?: string | null;
  }[];
}

export interface OrderPhysicalState {
  place: OrderPhysicalPlace;
  /**
   * Joy kodlari. Ombor joyi bittadan oshmaydi, qadoqlash javoni esa bir
   * nechta bo'lishi mumkin — katta buyurtma bitta katakka sig'maydi.
   * BO'SH bo'lishi ham normal: joy maydoni korxona sozlamasida
   * o'chirilgan bo'lsa buyum javonda turadi-yu, kodi yozilmaydi.
   */
  locations: string[];
  /**
   * Yetkazish mijoz bilan kelishilganmi.
   *
   * Bu joyni O'ZGARTIRMAYDI: reja gilamni javondan olib qo'ymaydi, uni
   * keyinroq sexdan beruvchi olib chiqadi. Aynan shu ikki narsani bir
   * o'qqa qo'shib yuborish chalkashlikni keltirib chiqargan edi.
   */
  deliveryPlanned: boolean;
}

/**
 * Javonga QO'YILGAN buyum holatlari — backenddagi `RACK_PLACED_STATUSES`
 * ning oynasi (`order-query.service.ts`).
 *
 * `packaging` ataylab yo'q: javon oldindan belgilangan bo'lsa ham buyum
 * hali qadoqlovchining QO'LIDA, javonda emas.
 */
const RACK_PLACED_ITEM_STATUSES = new Set([
  'packaged',
  'pending_storage',
  'ready_for_delivery',
]);

/** Buyurtma yopilgan — buyum tizimda emas, mijozda. */
function isClosed(order: OrderPhysicalStateInput): boolean {
  return (
    order.status === 'completed' ||
    order.status === 'cancelled' ||
    Boolean(order.deliveredAt) ||
    Boolean(order.completedAt)
  );
}

/**
 * Buyum ombor javonida turibdimi.
 *
 * Belgi `warehouse_location` EMAS, `stored_at` — joy maydoni korxona
 * sozlamasida o'chirilgan bo'lishi mumkin va o'shanda joy bo'sh
 * bo'ladi-yu, gilam baribir javonda turadi. Backenddagi ombor doirasi
 * (`applyWarehouseScope`) ham aynan shu ustunga qaraydi; joy esa eski
 * yozuvlar uchun zaxira belgi bo'lib qoladi.
 */
export function isOrderInWarehouse(
  order: Pick<
    OrderPhysicalStateInput,
    'storedAt' | 'warehouseLocation' | 'workshopReleasedAt'
  >,
): boolean {
  if (order.workshopReleasedAt) return false;
  return Boolean(order.storedAt || order.warehouseLocation?.trim());
}

/** Buyum turgan qadoqlash javonlari — takrorlanmagan, tartibi saqlangan. */
function collectRacks(order: OrderPhysicalStateInput): string[] {
  const racks: string[] = [];
  for (const item of liveItems(order.items ?? [])) {
    const rack = item.rackNumber?.trim();
    if (!rack) continue;
    if (!RACK_PLACED_ITEM_STATUSES.has(item.itemStatus ?? '')) continue;
    if (!racks.includes(rack)) racks.push(rack);
  }
  return racks;
}

/**
 * Buyurtmaning jismoniy holati. `null` — javob buyurtma darajasida YO'Q:
 * joyida yuvish (buyum mijozning uyida), yopilgan buyurtma (mijozda) yoki
 * sex ishi davom etayotgan bosqich (u yerda joy BUYUM darajasida bo'ladi
 * va jadvalda `collectItemPhysicalLocations` bilan ko'rsatiladi).
 */
export function resolveOrderPhysicalState(
  order: OrderPhysicalStateInput,
): OrderPhysicalState | null {
  if (order.fulfillmentMode === 'on_site') return null;
  if (isClosed(order)) return null;

  const deliveryPlanned = Boolean(order.deliveryScheduledAt);

  if (order.workshopReleasedAt) {
    return { place: 'released', locations: [], deliveryPlanned };
  }

  if (isOrderInWarehouse(order)) {
    const location = order.warehouseLocation?.trim();
    return {
      place: 'warehouse',
      locations: location ? [location] : [],
      deliveryPlanned,
    };
  }

  const racks = collectRacks(order);
  if (racks.length > 0) {
    return { place: 'packaging_rack', locations: racks, deliveryPlanned };
  }

  return null;
}

/**
 * i18n kaliti — joyning nomi.
 *
 * Matn BUYURTMA nomidan yozilgan («Buyurtma omborda»), buyum nomidan
 * emas: bu — buyurtma darajasidagi javob, bitta buyurtmada esa bir
 * nechta buyum bo'ladi. Joy nomi matnga qo'shilmaydi — ekranda alohida
 * chip bo'lib chiqadi (buyurtma bir necha javonda turishi mumkin).
 */
export function physicalPlaceLabelKey(place: OrderPhysicalPlace): string {
  return `orderDetail.physicalState.${place}`;
}

/**
 * i18n kaliti — joy yonidagi izoh (`null` — izoh yo'q).
 *
 * Qaysi izoh chiqishi SHU YERDA hal qilinadi, ekranda emas: web va mobil
 * bitta buyurtmani boshqacha o'qib qolmasin.
 */
export function physicalStateHintKey(state: OrderPhysicalState): string | null {
  if (state.place === 'released') {
    return 'orderDetail.physicalState.releasedHint';
  }
  if (state.place === 'warehouse') {
    // «Omborda + reja bor» va «omborda + reja yo'q» — aynan shu farq
    // ko'rinmasdi va foydalanuvchi holatni taxmin qilishga majbur edi.
    return state.deliveryPlanned
      ? 'orderDetail.physicalState.deliveryPlanned'
      : 'orderDetail.physicalState.deliveryNotPlanned';
  }
  // Javondagi buyumda izoh faqat reja bo'lsa: keyingi qadam — sexdan
  // berish. Rejasiz javon holatini status badge'i allaqachon aytadi.
  return state.deliveryPlanned
    ? 'orderDetail.physicalState.awaitingDispatch'
    : null;
}
