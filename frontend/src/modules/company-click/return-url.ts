/** Backend `return_url` ga shu belgini qo'yadi; mobil WebView shundan taniydi. */
const RETURN_MARK = 'clickPaid';

/**
 * Click havolasining qaytish manzilini xodim TURGAN sahifaga almashtiradi.
 *
 * Server `return_url` ni buyurtma tafsilotiga qotiradi: u havolani qaysi
 * ekrandan ochilishini bilmaydi. Shu sababdan haydovchi vazifalar ro'yxatidan
 * to'lovni ochsa, Click uni to'lovdan keyin boshqa sahifaga — buyurtma
 * tafsilotiga — tashlab yuborardi.
 *
 * Faqat SHU qurilmada ochiladigan havola uchun. QR, nusxa va ulashish
 * serverdagi manzil bilan qoladi: ular mijozning telefonida ochiladi, u yerda
 * «xodim turgan sahifa» degan narsa yo'q.
 *
 * Fayl UI import qilmaydi — web va mobil ulashadi.
 */
export function withClickReturnUrl(paymentUrl: string, currentUrl: string): string {
  try {
    const back = new URL(currentUrl);
    back.searchParams.set(RETURN_MARK, '1');
    const pay = new URL(paymentUrl);
    pay.searchParams.set('return_url', back.toString());
    return pay.toString();
  } catch {
    // Noto'g'ri manzil — havolani buzgandan ko'ra serverdagisi qolsin.
    return paymentUrl;
  }
}
