import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  actionCardText,
  actionResultText,
  isActionExpired,
  type AssistantActionProposal,
} from './actions';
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
  it('shoshilinch kartasi raqam va sabab bilan', () => {
    expect(actionCardText(urgent, t, (s) => s)).toEqual({
      title: '#452 buyurtmani shoshilinch qilish',
      lines: ['Sabab: Mijoz ertaga ketadi'],
    });
    expect(actionResultText({ ok: true, type: 'mark_urgent', orderNumber: 452 }, t)).toBe(
      '#452 shoshilinch qilindi',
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
    expect(card.title).toBe('#151 5 daqiqadan keyin ham shu holatda bo‘lsa xabar berish');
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
});
