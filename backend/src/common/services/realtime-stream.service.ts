import { Injectable, MessageEvent } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';

/**
 * Real vaqt uzatish qatlami (SSE transport).
 *
 * Ikki xil manzil bor:
 *  - `user:<id>`    — shaxsiy xabar (bildirishnoma, o'qilmaganlar soni);
 *  - `company:<id>` — korxona bo'yicha keng tarqatish (operatsiya doskalari).
 *
 * Bitta ulanish (tab) bir vaqtda bir nechta kanalni tinglashi mumkin, shuning
 * uchun bitta Subject bir nechta kanal to'plamiga yoziladi va ulanish uzilganda
 * hammasidan tozalanadi.
 *
 * CHEKLOV: holat xotirada saqlanadi — bu faqat bitta backend nusxasi ishlaganda
 * to'g'ri. Gorizontal kengaytirishda nusxalar orasida uzatish kerak bo'ladi
 * (Postgres LISTEN/NOTIFY yetarli, Redis shart emas) — o'shanda faqat shu
 * servisning ichi almashadi, chaqiruvchilar tegilmaydi.
 */
@Injectable()
export class RealtimeStreamService {
  private readonly channels = new Map<string, Set<Subject<MessageEvent>>>();

  static userChannel(userId: string): string {
    return `user:${userId}`;
  }

  static companyChannel(companyId: string): string {
    return `company:${companyId}`;
  }

  /** Bitta kirish (qurilma) — sessiya yopilganda shu ulanish uziladi. */
  static sessionChannel(sessionId: string): string {
    return `session:${sessionId}`;
  }

  /** Sessiyalar jadvalidan oldingi (`sid` siz) tokenlar bilan ochilgan ulanishlar. */
  static legacySessionChannel(userId: string): string {
    return `session-legacy:${userId}`;
  }

  /** Controller SSE endpointi shu Observable'ni qaytaradi. */
  subscribe(channelKeys: string[]): Observable<MessageEvent> {
    const subject = new Subject<MessageEvent>();
    const keys = [...new Set(channelKeys)];

    for (const key of keys) {
      let set = this.channels.get(key);
      if (!set) {
        set = new Set();
        this.channels.set(key, set);
      }
      set.add(subject);
    }

    return new Observable<MessageEvent>((observer) => {
      const sub = subject.subscribe(observer);
      return () => {
        sub.unsubscribe();
        for (const key of keys) {
          const bucket = this.channels.get(key);
          bucket?.delete(subject);
          if (bucket && bucket.size === 0) this.channels.delete(key);
        }
      };
    });
  }

  /** Foydalanuvchining barcha ochiq oynalariga. */
  pushToUser(userId: string, payload: Record<string, unknown>): void {
    this.push(RealtimeStreamService.userChannel(userId), payload);
  }

  /** Korxonaning shu kanalga ulangan barcha xodimlariga. */
  pushToCompany(companyId: string, payload: Record<string, unknown>): void {
    this.push(RealtimeStreamService.companyChannel(companyId), payload);
  }

  /**
   * Kanaldagi ulanishlarga oxirgi xabarni yuborib, ularni YOPISH. Sessiya
   * yopilganda ishlatiladi: ochiq ekran keyingi so'rovni kutmasdan login'ga
   * o'tadi. Ulanish uzilgach brauzer qayta ulanadi va 401 oladi.
   */
  close(key: string, payload: Record<string, unknown>): void {
    const set = this.channels.get(key);
    if (!set || set.size === 0) return;
    const message: MessageEvent = { data: payload };
    for (const subject of [...set]) {
      subject.next(message);
      subject.complete();
    }
  }

  isOnline(userId: string): boolean {
    const key = RealtimeStreamService.userChannel(userId);
    return (this.channels.get(key)?.size ?? 0) > 0;
  }

  private push(key: string, payload: Record<string, unknown>): void {
    const set = this.channels.get(key);
    if (!set || set.size === 0) return;
    const message: MessageEvent = { data: payload };
    for (const subject of set) {
      subject.next(message);
    }
  }
}
