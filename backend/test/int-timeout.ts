/**
 * `.int.spec` fayllar `beforeAll`da butun sxemani quradi. Bo'sh kompyuterda bu
 * 2-3 soniya, band paytda Jest'ning odatiy 5 soniyasidan oshadi va fayldagi
 * HAMMA test birga yiqiladi (2026-12-08, `company-entitlements.int.spec.ts`).
 *
 * Chegara shu yerda, chunki har faylga qo'lda yozilgani ko'pida unutilgan edi;
 * `test:int` buyrug'iga bayroq esa bitta faylni `npx jest <file>` bilan
 * yurgizganda ishlamaydi. Unit testlarda 5 soniya ATAYLAB qoladi: u yerda
 * osilib qolgan test tez bilinsin.
 */
if (expect.getState().testPath?.endsWith('.int.spec.ts')) {
  jest.setTimeout(60_000);
}
