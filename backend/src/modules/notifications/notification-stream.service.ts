import { Injectable, Logger, MessageEvent } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';

// Real vaqt uzatish qatlami (SSE transport).
// Har bir ulangan foydalanuvchi uchun bir nechta ochiq oyna (tab) bo'lishi mumkin,
// shuning uchun recipientId -> Subject to'plami ko'rinishida saqlaymiz.
@Injectable()
export class NotificationStreamService {
  private readonly logger = new Logger(NotificationStreamService.name);
  private readonly clients = new Map<string, Set<Subject<MessageEvent>>>();

  // Controller SSE endpointi shu Observable'ni qaytaradi. Ulanish uzilganda tozalanadi.
  subscribe(recipientId: string): Observable<MessageEvent> {
    const subject = new Subject<MessageEvent>();
    let set = this.clients.get(recipientId);
    if (!set) {
      set = new Set();
      this.clients.set(recipientId, set);
    }
    set.add(subject);

    return new Observable<MessageEvent>((observer) => {
      const sub = subject.subscribe(observer);
      return () => {
        sub.unsubscribe();
        const bucket = this.clients.get(recipientId);
        bucket?.delete(subject);
        if (bucket && bucket.size === 0) {
          this.clients.delete(recipientId);
        }
      };
    });
  }

  // Foydalanuvchining barcha ochiq oynalariga xabar yuboramiz.
  push(recipientId: string, payload: Record<string, unknown>): void {
    const set = this.clients.get(recipientId);
    if (!set || set.size === 0) return;
    const message: MessageEvent = { data: payload };
    for (const subject of set) {
      subject.next(message);
    }
  }

  isOnline(recipientId: string): boolean {
    return (this.clients.get(recipientId)?.size ?? 0) > 0;
  }
}
