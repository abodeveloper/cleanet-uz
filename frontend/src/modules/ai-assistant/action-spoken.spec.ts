import { describe, expect, it } from 'vitest';
import { actionSpoken } from './action-spoken';
import { withReplacedCards } from './actions';
import { historyOf } from './ask-history';
import { answerText } from './card-text';
import { uzLatn } from '@/i18n/locales/uz-latn';

const t = (key: string, v?: Record<string, string | number>) =>
  String(
    key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], uzLatn),
  ).replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v?.[k]));

describe('karta bosilgandan keyin', () => {
  it('nima bajarilgani aytiladi, tuzatsa bo‘ladiganiga taklif', () => {
    expect(actionSpoken(t, 'done', 'assign_driver', '№ 15 ga Sardor biriktirildi.')).toBe(
      'Tasdiqladingiz, bajarildi. № 15 ga Sardor biriktirildi. O‘zgartirish kerak bo‘lsa, shunchaki ayting.',
    );
    // Yuborilgan xabarni qaytarib bo'lmaydi — va'da ham berilmaydi.
    expect(actionSpoken(t, 'done', 'message_staff', 'Umidga xabar yuborildi')).toBe(
      'Tasdiqladingiz, bajarildi. Umidga xabar yuborildi.',
    );
    expect(actionSpoken(t, 'failed', 'remind_me', 'Vaqti o‘tgan')).toContain('Sababi: Vaqti o‘tgan.');
    expect(actionSpoken(t, 'cancelled', 'remind_me')).toBe('Bekor qildim, hech narsa yozilmadi.');
  });

  it('modelga natija BIR marta ketadi — kartaning holati bilan', () => {
    const sent = historyOf([
      { role: 'user', text: 'biriktir' },
      { role: 'assistant', text: 'Kartani tekshiring', actions: [{ state: 'done', note: '№ 15 ga Sardor' }] },
      { role: 'assistant', text: 'Tasdiqladingiz, bajarildi.', result: true },
    ]);
    expect(sent).toHaveLength(2);
    expect(sent[1].cards).toEqual([{ state: 'done', text: '№ 15 ga Sardor' }]);
  });

  it('kutayotgan karta nima haqida ekani ham ketadi, eskirgani — yo‘q', () => {
    const cards = (state?: 'replaced') =>
      historyOf([
        {
          role: 'assistant',
          text: 'Kartani tekshiring',
          actions: [{ state, type: 'assign_driver', about: '№ 15 ga Sardor' }],
        },
      ])[0].cards;
    expect(cards()).toEqual([{ state: 'pending', type: 'assign_driver', text: '№ 15 ga Sardor' }]);
    expect(cards('replaced')).toEqual([]);
  });

  it('shu buyurtmaning yangi kartasi eskisini yopadi, boshqasiniki — yo‘q', () => {
    const card = (orderId: string) =>
      ({ type: 'reschedule_order', token: orderId, params: { orderId } }) as never;
    const old = [{ actions: [card('a')] }, { actions: [card('b')] }] as Array<{
      actions: Array<{ state?: string }>;
    }>;
    const next = withReplacedCards(old as never, [card('a')]) as typeof old;
    expect(next.map((m) => m.actions[0].state)).toEqual(['replaced', undefined]);
  });

  it('«bosilmaguncha yozilmaydi» hal bo‘lgan karta ustida qolmaydi', () => {
    const card = (state: 'done' | 'failed' | 'pending') =>
      answerText({ text: 'Kartani tekshiring', cardPrompt: true, actions: [{ state } as never] });
    expect(card('done')).toBe('');
    expect(card('pending')).toBe('Kartani tekshiring');
    expect(card('failed')).toBe('Kartani tekshiring');
  });
});
