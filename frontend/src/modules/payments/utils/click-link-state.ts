/**
 * Ochiq onlayn Click havolasini EKRANDA qanday o'qish — web va mobil uchun
 * yagona qaror. Backend belgilari: `onlineClickLinkState`
 * (`common/utils/advance-payment.util.ts`).
 *
 * Havola OCHILGANI «to'lov kutilmoqda» degani EMAS: mijoz botda «To'lash»ni
 * bosib, to'lamay qo'yishi odatiy hol. Ilgari shunday havola haydovchining
 * yakunlash oynasini qulflab qo'yardi (naqd va qarz yopiq, tasdiqlash
 * to'silgan) va kartada «Click to'lovi kutilmoqda» deb turardi — haydovchi
 * pul kelyapti deb o'ylardi. Haqiqiy kutish faqat mijoz to'lovni AYNAN HOZIR
 * tasdiqlayotganda (Click Prepare): o'shanda naqd olish ikki marta to'lov
 * bo'lishi mumkin. Qolgan holatda server o'zi hal qiladi — naqd olinsa yoki
 * buyurtma yopilsa havola qoldiqqa moslanadi yoki yopiladi.
 */
export type OnlineClickLinkLike = {
  /** Mijoz to'lovni hozir tasdiqlayapti (Click Prepare o'tgan). */
  inProgress?: boolean | null;
  /** Havolani mijozning o'zi botdan ochgan. */
  byCustomer?: boolean | null;
};

/** Yakunlash oynasi naqd/qarzni faqat shu holatda qulflaydi. */
export function clickLinkBlocksCollection(
  link: OnlineClickLinkLike | null | undefined,
): boolean {
  return Boolean(link?.inProgress);
}

/** Kartadagi qator sarlavhasi — havola holatini rost aytadi. */
export function clickLinkLabelKey(
  link: OnlineClickLinkLike | null | undefined,
  asAdvance: boolean,
):
  | 'tasks.driver.onlineClickInProgress'
  | 'tasks.driver.onlineAdvancePending'
  | 'tasks.driver.onlinePaymentOpenedByCustomer'
  | 'tasks.driver.onlinePaymentPending' {
  if (link?.inProgress) return 'tasks.driver.onlineClickInProgress';
  if (asAdvance) return 'tasks.driver.onlineAdvancePending';
  if (link?.byCustomer) return 'tasks.driver.onlinePaymentOpenedByCustomer';
  return 'tasks.driver.onlinePaymentPending';
}
