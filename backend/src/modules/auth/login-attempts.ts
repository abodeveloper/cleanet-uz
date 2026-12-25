/** Bitta hisobga shu oynada ko'pi bilan shuncha xato parol. */
export const LOGIN_WINDOW_MS = 15 * 60_000;
export const LOGIN_MAX_FAILURES = 10;

/**
 * Kirish urinishlari TELEFON bo'yicha. `@Throttle` faqat manzil (IP) bo'yicha
 * sanaydi: parolni yuzta manzildan terganga u to'siq emas edi.
 *
 * Xotirada, bazada emas: joy parol tekshiruvidan OLDIN band qilinadi, shuning
 * uchun parallel so'rovlar chegarani aylanib o'tolmaydi. Server bitta nusxada
 * ishlaydi (`SessionsService` keshi ham shunday); deploy hisobni nollaydi.
 */
export class LoginAttempts {
  private readonly rows = new Map<string, { count: number; until: number }>();

  /** Urinishni sanaydi. `false` — chegara tugagan. */
  take(phone: string, now = Date.now()): boolean {
    const row = this.rows.get(phone);
    if (!row || row.until <= now) {
      this.prune(now);
      this.rows.set(phone, { count: 1, until: now + LOGIN_WINDOW_MS });
      return true;
    }
    if (row.count >= LOGIN_MAX_FAILURES) return false;
    row.count += 1;
    return true;
  }

  /**
   * Parol to'g'ri chiqdi — faqat SHU urinish qaytariladi. Hammasini nollash
   * rad etildi: egasi har kirganda begona yana 10 ta urinish olardi.
   */
  giveBack(phone: string): void {
    const row = this.rows.get(phone);
    if (row && row.count > 0) row.count -= 1;
  }

  /** Tasodifiy raqamlar terilganda xotira o'sib ketmasin. */
  private prune(now: number): void {
    if (this.rows.size < 5000) return;
    for (const [key, row] of this.rows)
      if (row.until <= now) this.rows.delete(key);
  }
}
