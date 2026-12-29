import type { LogisticsChain } from '../notifications/notification-recipients.service';
import type { AttentionItem } from './logistics-rules';
import { LogisticsAttentionNotifier } from './logistics-attention-notifier.service';

/** Skanerning o'zi: kimga, qachon va takrorsiz. Bosqich qoidasi — qo'shni specda. */
describe('LogisticsAttentionNotifier', () => {
  const START = new Date('2026-12-28T07:00:00Z'); // Toshkent 12:00
  const overdue = (
    n: number,
    over: Partial<AttentionItem> = {},
  ): AttentionItem => ({
    kind: 'driver_overdue',
    severity: 'bad',
    orderId: `o${n}`,
    orderNumber: n,
    customerName: 'Nodira',
    phase: 'pickup',
    driverId: 'drv-1',
    driverName: 'Bekzod',
    minutes: 40,
    startedAt: '2026-12-28T06:20:00.000Z',
    ...over,
  });
  const BIG: LogisticsChain = {
    workshop: ['pack'],
    office: ['op'],
    owner: ['boss'],
    operators: ['op'],
    vehicles: ['boss', 'garage'],
  };

  function setup(chain = BIG, openers: Record<string, string> = {}) {
    const claims = new Map<string, number>();
    const board = {
      attention: [] as AttentionItem[],
      failedVisits: [] as unknown[],
      demand: { status: 'enough' },
    };
    let clock = START.getTime();
    let sent: string[] = [];
    const texts: Record<string, any>[] = [];
    const notifier = new LogisticsAttentionNotifier(
      {
        query: (sql: string, [, keys]: [string, string[]]) => {
          if (sql.includes('operator_id')) {
            return Promise.resolve(
              keys
                .filter((id) => openers[id])
                .map((id) => ({ id, opener: openers[id] })),
            );
          }
          if (sql.includes('INSERT')) {
            const fresh = keys.filter((k) => !claims.has(k));
            fresh.forEach((k) => claims.set(k, clock));
            return Promise.resolve(
              fresh.map((reminder_key) => ({ reminder_key })),
            );
          }
          return Promise.resolve(
            keys
              .filter((k) => claims.has(k))
              .map((reminder_key) => ({
                reminder_key,
                minutes: String((clock - claims.get(reminder_key)!) / 60_000),
              })),
          );
        },
      } as never,
      { getLogistics: () => Promise.resolve(board) } as never,
      {
        deliver: (_c: string, rows: Record<string, any>[]) => {
          for (const r of rows) {
            sent.push(
              `${r.recipientId}: ${r.data.batchKind ?? r.data.msg}${r.data.count ? ` x${r.data.count}` : ''}`,
            );
            texts.push(r);
          }
          return Promise.resolve();
        },
      } as never,
      { logisticsChain: () => Promise.resolve(chain) } as never,
    );
    /** `minute` — kun boshidan necha daqiqa o'tgach skan bo'ldi. */
    const at = async (minute: number) => {
      clock = START.getTime() + minute * 60_000;
      sent = [];
      await notifier.scanCompany('c1', new Date(clock));
      return sent;
    };
    return { board, at, texts };
  }

  it('haydovchi → 15 daqiqada ofis → yana 30 daqiqada rahbar, har biri bir marta', async () => {
    const { board, at, texts } = setup();
    board.attention = [overdue(1)];
    expect(await at(0)).toEqual(['drv-1: logistics_driver_overdue_mine']);
    expect(await at(10)).toEqual([]);
    expect(await at(15)).toEqual(['op: logistics_driver_overdue']);
    expect(texts[1].data).toMatchObject({ toldTo: 'driver', toldMinutes: 15 });
    expect(texts[1].body).toContain('Haydovchiga 15 daqiqa oldin aytilgan');
    expect(await at(40)).toEqual([]);
    expect(await at(45)).toEqual(['boss: logistics_driver_overdue']);
    expect(texts[2].data).toMatchObject({ toldTo: 'office', toldMinutes: 30 });
    expect(await at(300)).toEqual([]);
  });

  it('haydovchi ulgursa ofis ham, rahbar ham bilmaydi', async () => {
    const { board, at } = setup();
    board.attention = [overdue(1)];
    await at(0);
    board.attention = [];
    expect(await at(20)).toEqual([]);
    expect(await at(60)).toEqual([]);
  });

  it('boshqa haydovchiga berilsa yoki yangi vaqt ham o‘tsa — zanjir boshidan', async () => {
    const { board, at } = setup();
    board.attention = [overdue(1)];
    await at(0);
    board.attention = [overdue(1, { driverId: 'drv-2' })];
    expect(await at(20)).toEqual(['drv-2: logistics_driver_overdue_mine']);
    board.attention = [overdue(1, { startedAt: '2026-12-28T08:00:00.000Z' })];
    expect(await at(70)).toEqual(['drv-1: logistics_driver_overdue_mine']);
  });

  it('katta korxona: bir turdagi 30 ta muammo ofisga bitta ro‘yxat', async () => {
    const { board, at, texts } = setup();
    board.attention = Array.from({ length: 30 }, (_, i) =>
      overdue(i + 1, {
        kind: 'unassigned_overdue',
        driverId: undefined,
        driverName: undefined,
      }),
    );
    expect(await at(0)).toEqual(['op: logistics_unassigned_overdue x30']);
    expect(texts[0]).toMatchObject({
      type: 'logistics_unassigned_overdue',
      watch: true,
    });
    expect(texts[0].data.url).toBe('/operations/logistics');
    expect(await at(5)).toEqual([]);
    expect(await at(30)).toEqual(['boss: logistics_unassigned_overdue x30']);
    expect(texts[1].data).toMatchObject({ toldTo: 'office', toldMinutes: 30 });
    expect(texts[1].body).toContain('Ofisga 30 daqiqa oldin aytilgan');
  });

  it('operatorda o‘zi ochgan (va operatorsiz) buyurtmalar alohida ro‘yxat', async () => {
    const { board, at, texts } = setup(BIG, {
      o1: 'op',
      o2: 'op',
      o3: 'other',
      o4: 'other',
    });
    board.attention = [1, 2, 3, 4, 5].map((n) =>
      overdue(n, {
        kind: 'unassigned_overdue',
        driverId: undefined,
        driverName: undefined,
      }),
    );
    expect(await at(0)).toEqual([
      'op: logistics_unassigned_overdue x3',
      'op: logistics_unassigned_overdue x2',
    ]);
    expect(texts.map((t) => t.mine)).toEqual([true, false]);
    // Rahbarda yorliq yo'q — unga bitta ro'yxat.
    expect(await at(30)).toEqual(['boss: logistics_unassigned_overdue x5']);
  });

  it('mijoz topilmadi: ofis hodisada bilgan, skaner faqat rahbarga chiqaradi', async () => {
    const { board, at } = setup();
    board.failedVisits = [
      {
        order: { id: 'o9', orderNumber: 9, customerName: 'Nodira' },
        reason: 'not_home',
        failedAt: START.toISOString(),
        driverName: 'Bekzod',
        note: null,
      },
    ];
    expect(await at(5)).toEqual([]);
    expect(await at(30)).toEqual(['boss: logistics_visit_failed']);
    expect(await at(35)).toEqual([]);
  });

  it('operatorsiz korxonada topilmagan mijoz rahbarga ikki marta aytilmaydi', async () => {
    const { board, at } = setup({
      workshop: ['boss'],
      office: ['boss'],
      owner: ['boss'],
      operators: [],
      vehicles: ['boss', 'garage'],
    });
    board.failedVisits = [
      {
        order: { id: 'o9', orderNumber: 9, customerName: 'Nodira' },
        reason: 'not_home',
        failedAt: START.toISOString(),
        driverName: 'Bekzod',
        note: null,
      },
    ];
    expect(await at(60)).toEqual([]);
    board.attention = [overdue(1)];
    expect(await at(65)).toEqual(['drv-1: logistics_driver_overdue_mine']);
    expect(await at(80)).toEqual(['boss: logistics_driver_overdue']);
  });

  it('qabul kutayotgan gilam avval tsexga; tunab qolgani haydovchiga jim', async () => {
    const { board, at, texts } = setup();
    board.attention = [
      overdue(1, { kind: 'stuck_handover', step: 'handed_over' }),
      overdue(2, { kind: 'stuck_in_van', overnight: true }),
    ];
    expect(await at(0)).toEqual([
      'pack: logistics_stuck_handover_intake',
      'drv-1: logistics_stuck_in_van_mine',
    ]);
    expect(texts[0].watch).toBeUndefined();
    expect(texts[1].quiet).toBe(true);
  });

  it('joy kun ichida qayta uzilsa — bu yangi hodisa, darrov rahbarga chiqmaydi', async () => {
    const { board, at } = setup();
    const lost = (minutes: number): AttentionItem => ({
      kind: 'signal_lost',
      severity: 'warn',
      driverId: 'drv-1',
      driverName: 'Bekzod',
      minutes,
    });
    board.attention = [lost(20)];
    expect(await at(0)).toEqual(['op: logistics_signal_lost']);
    board.attention = [lost(18)];
    expect(await at(200)).toEqual([]);
    board.attention = [lost(230)];
    expect(await at(210)).toEqual(['boss: logistics_signal_lost']);
  });
});
