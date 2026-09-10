import { OrderLifecycleStatus, isTerminalItemStatus } from '../enums';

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
