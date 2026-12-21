/**
 * Buyurtma holati — o'zbekcha, gap ichida (kichik harf). Model uchun matn
 * va Telegram/push xabarlarida; ilovada nom foydalanuvchi tilida
 * (`orderStatus.*`) chiziladi.
 */
export const ORDER_STAGE_LABEL_UZ: Record<string, string> = {
  pending: 'olib kelish kutilmoqda',
  in_transit: 'yo‘lda',
  pending_intake: 'tsexga qabul kutmoqda',
  queued: 'yuvish navbatida',
  washing: 'yuvilmoqda',
  washed: 'yuvilgan',
  packaging: 'qadoqlanmoqda',
  packaged: 'qadoqlangan',
  pending_storage: 'omborga qo‘yish kutmoqda',
  in_storage: 'omborda',
  ready_for_delivery: 'yetkazishga tayyor',
  out_for_delivery: 'yetkazilmoqda',
  completed: 'yetkazildi',
  cancelled: 'bekor qilindi',
};
