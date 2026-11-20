/**
 * Javobsiz qo'ng'iroq → so'rov qoidalari (`MissedCallRequestsService`).
 * Raqamlar ATAYLAB kodda: ular navbatning ishonchliligi, biznes qarori emas.
 */

/**
 * Qo'ng'iroq tugaganidan shuncha daqiqa kutiladi: odam darrov qayta
 * qo'ng'iroq qilib ulansa yoki operator o'sha zahoti qayta qo'ng'iroq qilsa,
 * ish ochilmaydi.
 */
export const MISSED_CALL_SETTLE_MINUTES = 3;

/**
 * Shundan eski javobsiz qo'ng'iroq so'rovga aylanmaydi. Provayder tarixidan
 * tiklangan (`importHistory`) ikki haftalik qo'ng'iroq bugun yangi ish bo'lib
 * chiqmasin; birinchi ishga tushirishda ham faqat yaqin qo'ng'iroqlar olinadi.
 */
export const MISSED_CALL_WINDOW_MINUTES = 120;

/** Bir yurishda ko'pi bilan shuncha qo'ng'iroq. */
export const MISSED_CALL_BATCH = 200;

/**
 * JAVOB BERILGAN, lekin natijasi yozilmagan kiruvchi qo'ng'iroq (2026-11-20,
 * 2-bosqich): operator gaplashdi-yu, «Mijoz bilan aloqa» yoki murojaatga
 * natija yozmadi — odam izsiz qolardi. Shuncha daqiqa kutiladi (operator
 * suhbatdan keyin formani to'ldirib ulgursin).
 */
export const ANSWERED_CALL_SETTLE_MINUTES = 15;
/** Shundan eski javob berilgan qo'ng'iroq ish bo'lmaydi. */
export const ANSWERED_CALL_WINDOW_MINUTES = 360;
/** Bundan qisqa suhbat — noto'g'ri raqam yoki uzilish, ish emas. */
export const ANSWERED_CALL_MIN_SECONDS = 20;
