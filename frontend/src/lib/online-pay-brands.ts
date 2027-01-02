export const RAHMAT_ICON = '/payment-brands/icons/rahmat.svg';
export const CLICK_ICON = '/payment-brands/icons/click.svg';

/**
 * Rahmat sahifasida mijoz tanlay oladigan karta va ilovalar. Bu FAQAT ma'lumot:
 * tanlov Rahmat'ning o'z sahifasida bo'ladi, shuning uchun hech qayerda
 * bosiladigan qilib chizilmaydi. Hammasi emas, eng ko'p ishlatiladigan sakkiztasi:
 * to'liq ro'yxat telefonda tiqilib qolardi (egasi A variantni tanladi, 2027-01-02).
 */
export const RAHMAT_PAY_BRANDS = [
  { id: 'uzcard', name: 'Uzcard' },
  { id: 'humo', name: 'Humo' },
  { id: 'visa', name: 'Visa' },
  { id: 'mastercard', name: 'Mastercard' },
  { id: 'payme', name: 'Payme' },
  { id: 'click', name: 'Click' },
  { id: 'uzum', name: 'Uzum' },
  { id: 'xazna', name: 'Xazna' },
].map((b) => ({ ...b, src: `/payment-brands/icons/${b.id}.svg` }));
