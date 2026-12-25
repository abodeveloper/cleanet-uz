import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { withReplacedCards,
  actionCardText,
  actionResultText,
  isActionExpired,
  type AssistantActionProposal,
} from './actions';
import { REMINDER_REPEATS } from './alerts';
import { uzLatn } from '@/i18n/locales/uz-latn';

const t = (key: string, params?: Record<string, string | number>) => {
  const value = key
    .split('.')
    .reduce<unknown>(
      (o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined),
      uzLatn,
    );
  if (typeof value !== 'string') return key;
  return value.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(params?.[k] ?? ''));
};

const urgent: AssistantActionProposal = {
  token: 'x',
  type: 'mark_urgent',
  params: { orderId: 'o1', orderNumber: 452, reason: 'Mijoz ertaga ketadi' },
  expiresAt: '2099-01-01T00:00:00Z',
};

/**
 * AI tasdiq kartasi — web va mobil bir xil matn chizadi, amal faqat
 * tugma bosilganda (`confirmAction`) bajariladi.
 */
describe('AI yordamchi tasdiq kartasi', () => {
  // Tarjima kaliti noto'g'ri bo'limga tushsa `check:i18n` jim qoladi, ekranda esa kod chiqadi.
  it('vaqt, haydovchi, hisobot va eslatma kartalarida xom kalit chiqmaydi', () => {
    const window = { at: '2026-12-26T10:00:00Z', end: null, kind: 'exact' as const };
    const base = { token: 'x', expiresAt: '2099-01-01T00:00:00Z' };
    const order = { orderId: 'o', orderNumber: 12 };
    const due = { text: 'Kassa', dueAt: window.at };
    const cards = [
      ...(['pickup', 'delivery', 'visit'] as const).flatMap((leg) => [
        {
          ...base,
          type: 'reschedule_order',
          params: { ...order, customerName: 'Ali', leg, window, before: leg === 'visit' ? null : window },
        },
        { ...base, type: 'assign_driver', params: { ...order, driverId: 'd', driverName: 'B', leg } },
        {
          ...base,
          type: 'assign_driver',
          params: { ...order, driverId: 'd', driverName: 'B', leg, release: true },
        },
      ]),
      ...(['sick', 'leave', 'unexcused'] as const).map((kind) => ({
        ...base,
        type: 'mark_absent',
        params: { staffName: 'Umid', workDate: '2026-12-25', kind, note: 'x' },
      })),
      ...[null, 'Jasur'].map((fromName) => ({
        ...base,
        type: 'assign_lead',
        params: { requestId: 'r', name: 'Kamola', staffName: 'Umid', fromName },
      })),
      ...(['expense', 'waiver'] as const).flatMap((kind) =>
        [true, false].map((accept) => ({
          ...base,
          type: 'decide_request',
          params: {
            kind,
            accept,
            amount: 85000,
            who: 'Bekzod',
            category: kind === 'expense' ? 'fuel' : null,
            orderNumber: kind === 'waiver' ? 12 : null,
            note: 'izoh',
            reason: accept ? null : 'chek yo‘q',
            fromCash: true,
          },
        })),
      ),
      ...[
        { result: 'no_answer', attempt: 3, closes: true, tells: true },
        { result: 'callback', callbackAt: window.at },
        { result: 'declined', declineReason: 'price', tells: true },
      ].map((p) => ({
        ...base,
        type: 'lead_outcome',
        params: { requestId: 'r', name: 'Kamola', ...p },
      })),
      ...(['standard', 'express'] as const).map((orderType) => ({
        ...base,
        type: 'change_order',
        params: { ...order, customerName: 'Ali', change: 'type', orderType },
      })),
      ...[null, window.at].map((before) => ({
        ...base,
        type: 'change_order',
        params: { ...order, customerName: null, change: 'deadline', deadline: window.at, before },
      })),
      ...(['rewash', 'discount', 'apology', 'unfounded'] as const).map((resolution) => ({
        ...base,
        type: 'close_complaint',
        params: { ...order, complaintId: 'k', customerName: 'Ali', resolution, note: 'izoh' },
      })),
      ...REMINDER_REPEATS.map((repeat) => ({
        ...base,
        type: 'remind_me',
        params: { ...due, repeat, moveId: 'm' },
      })),
      { ...base, type: 'remind_me', params: { ...due, forName: 'Umid' } },
      { ...base, type: 'remind_me', params: { ...due, report: 'day_result' } },
      {
        ...base,
        type: 'watch_order',
        params: { ...order, kind: 'reaches', target: 'packaged', minutes: 30, stage: 'washing' },
      },
    ] as AssistantActionProposal[];
    const text = cards.flatMap((c) => {
      const { title, lines } = actionCardText(c, t, (x) => x);
      return [title, ...lines];
    });
    text.push(
      ...(
        [
          { ok: true, type: 'change_order', orderNumber: 1, change: 'type', orderType: 'express' },
          { ok: true, type: 'change_order', orderNumber: 1, change: 'type', orderType: 'standard' },
          { ok: true, type: 'change_order', orderNumber: 1, change: 'deadline', deadline: window.at },
          { ok: true, type: 'close_complaint', orderNumber: 1 },
          { ok: true, type: 'decide_request', kind: 'expense', accept: true, amount: 5000 },
          { ok: true, type: 'decide_request', kind: 'expense', accept: false, amount: 5000 },
          { ok: true, type: 'decide_request', kind: 'waiver', accept: true, amount: 5000 },
          { ok: true, type: 'decide_request', kind: 'waiver', accept: false, amount: 5000 },
          { ok: true, type: 'mark_absent', staffName: 'U', kind: 'sick' },
          { ok: true, type: 'assign_lead', name: 'K', staffName: 'U' },
          { ok: true, type: 'lead_outcome', result: 'no_answer', name: 'K' },
          { ok: true, type: 'lead_outcome', result: 'callback', name: 'K' },
          { ok: true, type: 'lead_outcome', result: 'declined', name: 'K' },
        ] as const
      ).map((r) => actionResultText(r, t)),
    );
    expect(text.filter((x) => /[a-z]\.[a-z]+[._]/i.test(x))).toEqual([]);
  });

  it('shoshilinch kartasi raqam va sabab bilan', () => {
    expect(actionCardText(urgent, t, (s) => s)).toEqual({
      title: '№\u00a0452 buyurtmani shoshilinch qilish',
      lines: ['Sabab: Mijoz ertaga ketadi'],
    });
    expect(actionResultText({ ok: true, type: 'mark_urgent', orderNumber: 452 }, t)).toBe(
      '№\u00a0452 shoshilinch qilindi',
    );
  });

  it('qo‘ng‘iroq kartasi: ko‘p ismda «va yana N ta», o‘tkazib yuborilganlar aytiladi', () => {
    const customers = Array.from({ length: 7 }, (_, i) => ({ id: `c${i}`, name: `Mijoz ${i}` }));
    const card = actionCardText(
      {
        token: 'y',
        type: 'schedule_call',
        params: { customers, scheduledAt: '2026-10-22T05:00:00Z', note: 'Qaytarish' },
        expiresAt: '2099-01-01T00:00:00Z',
      },
      t,
      () => '22-oktabr 10:00',
    );
    expect(card.title).toBe('7 ta mijozga qo‘ng‘iroq rejalashtirish');
    expect(card.lines[0]).toContain('va yana 2 ta');
    expect(card.lines[1]).toBe('Qachon: 22-oktabr 10:00');
    expect(
      actionResultText({ ok: true, type: 'schedule_call', scheduled: 5, skipped: 2 }, t),
    ).toBe('5 ta qo‘ng‘iroq rejalashtirildi. 2 tasida allaqachon rejalashtirilgan qo‘ng‘iroq bor.');
  });

  it('kuzatuv kartasi: holat nomi tilda, cheklangan muddat aytiladi', () => {
    const card = actionCardText(
      {
        token: 'w',
        type: 'watch_order',
        params: {
          orderId: 'o',
          orderNumber: 151,
          kind: 'stays',
          minutes: 5,
          requestedMinutes: 1,
          stage: 'washing',
        },
        expiresAt: '2099-01-01T00:00:00Z',
      },
      t,
      (s) => s,
    );
    expect(card.title).toBe('№\u00a0151 5 daqiqadan keyin ham shu holatda bo‘lsa xabar berish');
    expect(card.lines).toContain('Hozir: Yuvilmoqda');
    expect(card.lines.join(' ')).toContain('chegaradan tashqarida');
    expect(card.lines).toContain('Xabar faqat sizga keladi');
  });

  it('muddati o‘tgan karta bosilmaydi', () => {
    expect(isActionExpired({ ...urgent, expiresAt: '2000-01-01T00:00:00Z' })).toBe(true);
    expect(isActionExpired(urgent)).toBe(false);
  });

  it('web va mobil kartasi shu bitta matn qatlamini ishlatadi', () => {
    const root = resolve(__dirname, '../../..');
    for (const file of [
      'src/components/ai/AssistantActionCard.tsx',
      '../mobile/src/features/assistant/AssistantActionCard.tsx',
    ]) {
      const src = readFileSync(resolve(root, file), 'utf8');
      expect(src).toContain('actionCardText(');
      expect(src).toContain('confirmAction(');
    }
  });
  it('ko‘rsatkich kuzatuvi kartasi: shart, vaqt, hozirgi qiymat; to‘xtatish ro‘yxati', () => {
    const card = actionCardText(
      {
        token: 'x',
        type: 'watch_metric',
        params: {
          metric: 'revenue',
          direction: 'below',
          threshold: 1_000_000,
          checkMinute: 20 * 60,
          daily: true,
          firstDay: 'today',
          current: 640_000,
        },
        expiresAt: '2099-01-01T00:00:00Z',
      },
      t,
      (x) => x,
    );
    expect(card.title).toBe('Xabar berish: Bugungi tushum 1\u00a0000\u00a0000 so‘mdan kam bo‘lsa');
    expect(card.lines[0]).toBe('Tekshiriladi: har kuni 20:00 da, 30 kun');
    expect(card.lines[1]).toBe('Hozir: 640 000 so‘m');
    const stop = actionCardText(
      {
        token: 'x',
        type: 'stop_metric_watch',
        params: {
          watches: [
            { id: 'w1', metric: 'orders_created', direction: 'above', threshold: 50 },
          ],
        },
        expiresAt: '2099-01-01T00:00:00Z',
      },
      t,
      (x) => x,
    );
    expect(stop.lines).toEqual(['Bugun ochilgan buyurtmalar 50 tadan oshsa']);
    expect(
      actionResultText(
        {
          ok: true,
          type: 'watch_metric',
          metric: 'revenue',
          daily: true,
          startsOn: '2026-11-14',
          endsOn: '2026-12-13',
        },
        t,
      ),
    ).toBe('Kuzatuv qo‘yildi — 13.12.2026 gacha har kuni');
  });
});

describe('AI pul amallari kartasi', () => {
  const fmt = (iso: string) => iso;
  it('chiqim: summa so‘m bilan, tur nomi va kassir tasdig‘i aytiladi', () => {
    const c = actionCardText(
      {
        token: 'x',
        type: 'record_expense',
        params: { jti: 'j', amount: 85000, category: 'fuel', note: 'benzin', pocket: false, holds: false },
        expiresAt: '2099-01-01T00:00:00Z',
      },
      t,
      fmt,
    );
    expect(c.title).toMatch(/85.000 so‘m/);
    expect(c.lines.join(' ')).toContain('Yoqilg');
    expect(c.lines.join(' ')).toContain('Pul berildi');
  });

  it('qarz: oldin → keyin; natija qolgan qarzni aytadi', () => {
    const c = actionCardText(
      {
        token: 'x',
        type: 'receive_debt',
        params: {
          jti: 'j',
          customerId: 'c',
          customerName: 'Sardor',
          amount: 200000,
          method: 'cash',
          debt: 300000,
          orderNumber: 12,
        },
        expiresAt: '2099-01-01T00:00:00Z',
      },
      t,
      fmt,
    );
    expect(c.title).toContain('Sardor');
    expect(c.lines.join(' ')).toMatch(/300.000 so‘m → 100.000 so‘m/);
    expect(
      actionResultText(
        { ok: true, type: 'receive_debt', amount: 200000, customerName: 'Sardor', debtAfter: 100000 },
        t,
      ),
    ).toMatch(/100.000 so‘m/);
  });

  it('buyurtma ochish: mijoz, xizmat va dona soni kartada', () => {
    const c = actionCardText(
      {
        token: 'x',
        type: 'create_order_draft',
        params: {
          jti: 'j',
          customerId: 'c',
          customerName: 'Sardor Rahimov',
          phoneTail: '5666',
          newCustomer: false,
          mode: 'workshop',
          pickup: 'driver',
          express: true,
          note: 'gilam yuvish, 2 dona',
        },
        expiresAt: '2099-01-01T00:00:00Z',
      },
      t,
      fmt,
    );
    expect(c.title).toBe('Sardor Rahimov uchun yangi buyurtma');
    expect(c.lines).toEqual([
      'Telefon oxiri: …5666',
      'Olib ketib yuvish — haydovchi olib keladi',
      'Tezkor buyurtma',
      'Izoh: gilam yuvish, 2 dona',
      'Buyumlar va o‘lchamlar qabulda kiritiladi.',
    ]);
    expect(
      actionResultText(
        { ok: true, type: 'create_order_draft', orderId: 'o', orderNumber: 453, customerName: 'Sardor Rahimov' },
        t,
      ),
    ).toBe('Sardor Rahimov uchun №\u00a0453 buyurtma ochildi.');
  });

  it('buyurtma ochish: ogohlantirish birinchi, manzil va vaqt o‘z qatorida', () => {
    const card = (params: Record<string, unknown>) =>
      actionCardText(
        {
          token: 'x',
          type: 'create_order_draft',
          params: {
            jti: 'j',
            customerId: 'c',
            customerName: 'Sardor',
            phoneTail: '5666',
            newCustomer: false,
            mode: 'workshop',
            pickup: 'driver',
            express: false,
            note: '',
            ...params,
          },
          expiresAt: '2099-01-01T00:00:00Z',
        },
        t,
        fmt,
      ).lines;
    const full = card({
      openOrder: { orderNumber: 440 },
      saidName: 'Botir',
      address: 'Chilonzor 5',
      window: { at: '2099-01-02T09:00:00.000Z', end: '2099-01-02T12:00:00.000Z', kind: 'range' },
    });
    expect(full[0]).toBe('Diqqat: bu mijozda hali olib kelinmagan №\u00a0440 buyurtma bor');
    expect(full[1]).toContain('«Botir»');
    expect(full.join('\n')).toContain('Manzil: Chilonzor 5');
    expect(full.join('\n')).toMatch(/Vaqti: .*14:00–17:00/);
    const bare = card({ savedAddress: 'Olmazor', unknown: ['name', 'time'] });
    expect(bare).toContain('Manzil (mijoz kartasidan): Olmazor');
    expect(bare).toContain('Aytilmagan: ism, vaqt. Keyin buyurtmada to‘ldiriladi.');
  });

  it('buyurtma bekor qilish: raqam va sabab kartada', () => {
    const c = actionCardText(
      {
        token: 'x',
        type: 'cancel_order',
        params: {
          jti: 'j',
          orderId: 'o',
          orderNumber: 452,
          category: 'customer_refused',
          reason: 'Mijoz rad javob berdi',
        },
        expiresAt: '2099-01-01T00:00:00Z',
      },
      t,
      fmt,
    );
    expect(c.title).toBe('№\u00a0452 buyurtmani bekor qilish');
    expect(c.lines[0]).toBe('Sabab: Mijoz rad javob berdi');
    expect(c.lines[1]).toBe('Turi: Mijoz voz kechdi');
    expect(
      actionResultText({ ok: true, type: 'cancel_order', orderId: 'o', orderNumber: 452 }, t),
    ).toBe('№\u00a0452 buyurtma bekor qilindi.');
  });

  it('yangi mijoz va eski (saqlangan) buyurtma kartasi ham o‘qiladi', () => {
    const base = { token: 'x', type: 'create_order_draft' as const, expiresAt: '2099-01-01T00:00:00Z' };
    const fresh = actionCardText(
      {
        ...base,
        params: {
          jti: 'j',
          customerId: null,
          customerName: 'Aziz',
          newCustomer: true,
          phone: '+998901235666',
          mode: 'on_site',
          pickup: 'driver',
          express: false,
          note: '',
        },
      },
      t,
      fmt,
    );
    expect(fresh.lines.slice(0, 2)).toEqual([
      'Yangi mijoz qo‘shiladi: +998 90 123 56 66',
      'Joyida yuvish',
    ]);
    const old = actionCardText(
      {
        ...base,
        params: { jti: 'j', customerId: 'c', customerName: 'Ali', serviceName: 'Gilam', quantity: 2 },
      },
      t,
      fmt,
    );
    expect(old.lines[0]).toBe('Gilam ×2');
  });
});

describe('tuzatilgan buyurtma kartasi (owner 2026-12-25)', () => {
  const card = (extra: object, state?: string) =>
    ({
      token: Math.random().toString(),
      type: 'create_order_draft',
      expiresAt: '',
      state,
      params: { jti: 'j', customerId: 'c', customerName: 'Aziz', fullPhone: '+998935227640', ...extra },
    }) as never;

  it('eski karta yopiladi, bajarilgani tegilmaydi', () => {
    const old = [{ actions: [card({}, 'done')] }, { actions: [card({})] }];
    const next = withReplacedCards(old, [card({ replaces: true })]) as Array<{ actions: Array<{ state?: string }> }>;
    expect(next.map((m) => m.actions[0].state)).toEqual(['done', 'replaced']);
  });

  it('yangi (boshqa) buyurtma eski kartani yopmaydi', () => {
    const old = [{ actions: [card({})] }];
    expect(withReplacedCards(old, [card({})])).toBe(old);
  });

  it('telefon to‘liq ko‘rinadi', () => {
    const { lines } = actionCardText(card({}), (k, p) => `${k} ${p?.phone ?? ''}`, (x) => x);
    expect(lines.join('\n')).toContain('+998 93 522 76 40');
  });
});
