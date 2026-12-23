interface Remembered {
  at: number;
  value: unknown;
}

/**
 * Muvaffaqiyatli yaratish amalining javobini qisqa vaqt eslab turadi: aynan
 * o'sha so'rov takrorlansa yangi yozuv ochilmaydi, birinchi javob qaytadi.
 */
export class RepeatMemory {
  private readonly seen = new Map<string, Remembered>();

  constructor(
    private readonly windowMs = 10_000,
    private readonly now: () => number = Date.now,
  ) {}

  get size(): number {
    return this.seen.size;
  }

  recall(key: string): { value: unknown } | null {
    this.forgetOld();
    const hit = this.seen.get(key);
    return hit ? { value: hit.value } : null;
  }

  remember(key: string, value: unknown): void {
    this.forgetOld();
    this.seen.set(key, { at: this.now(), value });
  }

  private forgetOld(): void {
    const edge = this.now() - this.windowMs;
    // Map qo'shilgan tartibda yuradi — birinchi yangisida to'xtash mumkin.
    for (const [key, { at }] of this.seen) {
      if (at > edge) break;
      this.seen.delete(key);
    }
  }
}
