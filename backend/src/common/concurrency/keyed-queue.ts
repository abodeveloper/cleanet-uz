/**
 * Bitta kalit bo'yicha ishlar NAVBAT bilan bajariladi, boshqa kalitlar kutmaydi.
 *
 * Kalitlar har doim berilgan tartibda, birma-bir olinadi. Uzoq ishlayotgan amal
 * qolganlarni abadiy ushlab turmasin: `maxWaitMs` dan keyin navbatdagi baribir
 * boshlanadi (pul yoziladigan joyda baza qulfi baribir bor).
 */
export class KeyedQueue {
  private readonly tails = new Map<string, Promise<void>>();

  constructor(private readonly maxWaitMs = 20_000) {}

  /** Kuzatuv va test uchun: hozir nechta kalit band. */
  get size(): number {
    return this.tails.size;
  }

  async run<T>(keys: readonly string[], task: () => Promise<T>): Promise<T> {
    const releases: Array<() => void> = [];
    try {
      for (const key of new Set(keys)) releases.push(await this.acquire(key));
      return await task();
    } finally {
      for (const release of releases.reverse()) release();
    }
  }

  private async acquire(key: string): Promise<() => void> {
    const previous = this.tails.get(key);
    let release!: () => void;
    const done = new Promise<void>((resolve) => (release = resolve));
    const tail = (previous ?? Promise.resolve()).then(() => done);
    this.tails.set(key, tail);
    void tail.then(() => {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    });
    if (previous) await this.waitAtMost(previous);
    return release;
  }

  private async waitAtMost(previous: Promise<void>): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    const limit = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, this.maxWaitMs);
    });
    await Promise.race([previous, limit]);
    clearTimeout(timer);
  }
}
