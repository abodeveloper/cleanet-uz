import { firstValueFrom, take, toArray } from 'rxjs';
import { RealtimeStreamService } from './realtime-stream.service';

describe('RealtimeStreamService', () => {
  let service: RealtimeStreamService;

  beforeEach(() => {
    service = new RealtimeStreamService();
  });

  it('shaxsiy kanalga yuborilgan xabar faqat o‘sha foydalanuvchiga boradi', () => {
    const mine: unknown[] = [];
    const other: unknown[] = [];
    const subMine = service
      .subscribe([RealtimeStreamService.userChannel('u1')])
      .subscribe((m) => mine.push(m.data));
    const subOther = service
      .subscribe([RealtimeStreamService.userChannel('u2')])
      .subscribe((m) => other.push(m.data));

    service.pushToUser('u1', { kind: 'unread', unreadCount: 3 });

    expect(mine).toEqual([{ kind: 'unread', unreadCount: 3 }]);
    expect(other).toEqual([]);
    subMine.unsubscribe();
    subOther.unsubscribe();
  });

  it('korxona kanali barcha ulangan xodimlarga tarqaladi', () => {
    const received: unknown[] = [];
    const subs = ['u1', 'u2'].map((id) =>
      service
        .subscribe([
          RealtimeStreamService.userChannel(id),
          RealtimeStreamService.companyChannel('c1'),
        ])
        .subscribe((m) => received.push(m.data)),
    );

    service.pushToCompany('c1', { kind: 'ops', topic: 'workshop' });

    expect(received).toHaveLength(2);
    subs.forEach((s) => s.unsubscribe());
  });

  it('bitta ulanish ikkala kanalni ham oladi', async () => {
    const events = firstValueFrom(
      service
        .subscribe([
          RealtimeStreamService.userChannel('u1'),
          RealtimeStreamService.companyChannel('c1'),
        ])
        .pipe(take(2), toArray()),
    );

    service.pushToUser('u1', { kind: 'unread', unreadCount: 1 });
    service.pushToCompany('c1', { kind: 'ops', topic: 'queues' });

    expect((await events).map((m) => m.data)).toEqual([
      { kind: 'unread', unreadCount: 1 },
      { kind: 'ops', topic: 'queues' },
    ]);
  });

  it('ulanish uzilganda barcha kanallardan tozalanadi', () => {
    const sub = service
      .subscribe([
        RealtimeStreamService.userChannel('u1'),
        RealtimeStreamService.companyChannel('c1'),
      ])
      .subscribe();

    expect(service.isOnline('u1')).toBe(true);
    sub.unsubscribe();
    expect(service.isOnline('u1')).toBe(false);

    // Kanal bo'sh bo'lgach yuborish xatoga olib kelmasin.
    expect(() =>
      service.pushToCompany('c1', { kind: 'ops', topic: 'logistics' }),
    ).not.toThrow();
  });
});
