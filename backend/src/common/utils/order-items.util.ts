import { OrderLifecycleStatus, isTerminalItemStatus } from '../enums';

/**
 * Yuvishdan O'TGAN holatlar — yuvuvchi kartasida «nechtasi tayyor»
 * shu to'plam bo'yicha sanaladi. `washing` kirmaydi: hali qo'lda.
 */
const WASH_PASSED_STATUSES: ReadonlySet<OrderLifecycleStatus> = new Set([
  OrderLifecycleStatus.WASHED,
  OrderLifecycleStatus.PACKAGING,
  OrderLifecycleStatus.PACKAGED,
  OrderLifecycleStatus.PENDING_STORAGE,
  OrderLifecycleStatus.IN_STORAGE,
  OrderLifecycleStatus.READY_FOR_DELIVERY,
  OrderLifecycleStatus.OUT_FOR_DELIVERY,
  OrderLifecycleStatus.COMPLETED,
]);

/**
 * Qadoqlashdan O'TGAN holatlar — qadoqlovchi kartasidagi progress.
 * `packaging` kirmaydi: hali qo'lda.
 */
const PACK_PASSED_STATUSES: ReadonlySet<OrderLifecycleStatus> = new Set([
  OrderLifecycleStatus.PACKAGED,
  OrderLifecycleStatus.PENDING_STORAGE,
  OrderLifecycleStatus.IN_STORAGE,
  OrderLifecycleStatus.READY_FOR_DELIVERY,
  OrderLifecycleStatus.OUT_FOR_DELIVERY,
  OrderLifecycleStatus.COMPLETED,
]);

/** Sex navbatidagi buyurtma progressi (tirik buyumlar bo'yicha). */
export type OrderItemStageProgress = {
  total: number;
  /** Hozir yuvilayotgan (`washing`). */
  washing: number;
  /** Yuvishdan o'tgan (washed va undan keyin). */
  washed: number;
  /** Hozir qadoqlanayotgan (`packaging`). */
  packaging: number;
  /** Qadoqlashdan o'tgan (packaged va undan keyin). */
  packaged: number;
  /**
   * Yuvilgan, lekin hali qadoqlab bo'lmaydiganlar: quriyapti yoki qo'shimcha
   * ish («Dazmol») kutyapti. Ilgari ular «qadoqlashga tayyor» deb sanalardi.
   */
  drying?: number;
  inWork?: number;
};

/**
 * BUYURTMANING TIRIK BUYUMLARI — chiqib ketganlari (bekor qilingan /
 * yo'qolgan) tashlanadi.
 *
 * **Qachon ishlatiladi:** buyurtma BO'YLAB umumiy shart tekshirganda —
 * «hamma buyum qadoqlanganmi?», «biror buyum hali tayyor emasmi?».
 * Chiqib ketgan buyum oqimdan chiqqan: uni kutish buyurtmani abadiy
 * ochiq qoldiradi va amalni to'sib qo'yadi.
 *
 * Aynan shu unutilgani uchun bitta bekor qilingan buyum:
 *  • «Buyurtma tayyor» bildirishnomasini butunlay o'chirib qo'ygan;
 *  • «Yetkazish haydovchisini tayinlash» ni «barcha buyumlar qadoqlanmagan»
 *    degan xato bilan bloklab turgan;
 *  • joyida yuvishda ishni boshlash/bekor qilishni to'sgan.
 *
 * **Qachon ishlatilmaydi:** foydalanuvchi ANIQ tanlagan buyumlar ustidagi
 * tekshiruv (`dto.itemIds`). U yerda bekor qilingan buyum tanlangan bo'lsa,
 * xato — to'g'ri javob.
 *
 * `syncOrderStatus` ham xuddi shu qoida bo'yicha ishlaydi
 * (`order-support.service.ts`) — ikkovi bir xil bo'lishi SHART, aks holda
 * buyurtma holati bilan amallar bir-biriga zid bo'lib qoladi.
 */
export function liveOrderItems<T extends { itemStatus: OrderLifecycleStatus }>(
  items: readonly T[] | null | undefined,
): T[] {
  return (items ?? []).filter((item) => !isTerminalItemStatus(item.itemStatus));
}

/**
 * BUYURTMA BO'YICHA SEX PROGRESSI — yuvuvchi/qadoqlovchi kartasida
 * «bu buyurtmada nechtasi o'tdi / jami qancha» deb ko'rsatiladi.
 *
 * Sanash KUMULYATIV: bitta buyum qadoqlangach u hali ham «yuvilgan»
 * hisoblanadi. Aks holda (faqat aniq holat) qadoqlashga o'tganda
 * «yuvilgan» soni pasayib, odamni chalkashtirardi.
 *
 * Chiqib ketgan buyum (`cancelled`/`lost`) jami va tayyorga kirmaydi —
 * mijoz ular uchun kutmaydi.
 */
export function buildOrderItemStageProgress(
  items: readonly { itemStatus: OrderLifecycleStatus }[] | null | undefined,
): OrderItemStageProgress {
  const live = liveOrderItems(items);
  let washing = 0;
  let washed = 0;
  let packaging = 0;
  let packaged = 0;
  for (const item of live) {
    if (item.itemStatus === OrderLifecycleStatus.WASHING) washing += 1;
    if (item.itemStatus === OrderLifecycleStatus.PACKAGING) packaging += 1;
    if (WASH_PASSED_STATUSES.has(item.itemStatus)) washed += 1;
    if (PACK_PASSED_STATUSES.has(item.itemStatus)) packaged += 1;
  }
  return { total: live.length, washing, washed, packaging, packaged };
}

/**
 * CHIQIB KETGAN BUYUMNING IZOHI — navbat javoblariga qo'shiladi.
 *
 * Navbat kartalarida buyum chizilgan holda, qizil belgi bilan turadi —
 * lekin javobda faqat `itemStatus` bo'lgani uchun ekranda «nima bo'ldi?»
 * degan savol javobsiz qolardi: `lost` holati HAR DOIM «Kelmadi» deb
 * o'qilar (holbuki buyum qadoqlangandan keyin ham yo'qolishi mumkin),
 * odam yozgan sabab esa umuman ko'rinmasdi. Farq ma'lumotda bor:
 * `lost_from_status` va sabab matni.
 *
 * Maydonlar FAQAT chiqib ketgan buyumda qo'shiladi — har bir tirik
 * buyumga uchta bo'sh maydon yozish navbat javobini bekorga
 * kattalashtirardi (bitta kartada o'nlab buyum bo'ladi).
 */
export function terminalItemFields(item: {
  itemStatus: OrderLifecycleStatus;
  lostFromStatus?: OrderLifecycleStatus | null;
  lostReason?: string | null;
  cancelReason?: string | null;
}): {
  lostFromStatus?: OrderLifecycleStatus | null;
  lostReason?: string | null;
  cancelReason?: string | null;
} {
  if (!isTerminalItemStatus(item.itemStatus)) return {};
  return {
    lostFromStatus: item.lostFromStatus ?? null,
    lostReason: item.lostReason ?? null,
    cancelReason: item.cancelReason ?? null,
  };
}
