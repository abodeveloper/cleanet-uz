import { describe, expect, it } from 'vitest';
import { buildConversation, replyChannel } from './conversation';

const at = (m: number) => new Date(Date.UTC(2026, 11, 25, 8, m)).toISOString();
const request = {
  source: 'instagram',
  createdAt: at(0),
  submittedAt: null,
  lastMissedCallAt: null,
  missedCalls: 0,
  attemptLog: [{ at: at(20), byName: 'Dilnoza', result: 'call_in' as const }],
} as never;
const ig = (id: string, m: number, direction: 'in' | 'out', byAi = false) => ({
  id,
  direction,
  text: id,
  attachments: [],
  sentAt: at(m),
  sentById: null,
  byAi,
});
const tg = (id: string, m: number, direction: 'in' | 'out') => ({
  id,
  direction,
  text: id,
  sentAt: at(m),
  byAi: false,
  sentById: null,
});

describe('bitta suhbat oqimi', () => {
  const entries = buildConversation({
    request,
    instagram: { messages: [ig('salom', 1, 'in'), ig('ai', 2, 'out', true)] },
    telegram: { messages: [tg('manzil', 30, 'in'), tg('rahmat', 31, 'out')] },
    notes: [{ id: 'n', text: 'VIP', createdAt: at(25), author: null }],
  });

  it('ikki kanal, qo‘ng‘iroq va izoh vaqti bo‘yicha, har xabarda kanali', () => {
    expect(
      entries.map((e) => (e.kind === 'message' ? `${e.channel}:${e.side}` : e.kind)),
    ).toEqual([
      'instagram:in',
      'instagram:ai',
      'attempt',
      'note',
      'telegram:in',
      'telegram:operator',
    ]);
  });

  it('javob mijoz oxirgi yozgan kanalga; u yopiq bo‘lsa ikkinchisiga', () => {
    expect(replyChannel(entries, { telegram: true, instagram: true })).toBe('telegram');
    expect(replyChannel(entries, { telegram: false, instagram: true })).toBe('instagram');
    expect(replyChannel(entries, { telegram: false, instagram: false })).toBeNull();
    // Hali yozmagan, lekin botga ulangan mijoz — Telegram.
    expect(replyChannel([], { telegram: true, instagram: false })).toBe('telegram');
  });

  it('eski bot suhbati: savoldan keyin javobi, javobsizi — «AI javob bera olmadi»', () => {
    const old = buildConversation({
      request: { ...(request as object), source: 'bot_chat', attemptLog: [] } as never,
      oldBotChat: [
        { id: '1', question: 'Narx?', answer: '15 000', outcome: 'ok', at: at(3) },
        { id: '2', question: 'Qachon?', answer: null, outcome: 'failed', at: at(4) },
      ],
    });
    expect(old.map((e) => e.id)).toEqual([
      'opened',
      'telegram-q-1',
      'telegram-a-1',
      'telegram-q-2',
      'f-2',
    ]);
  });
});
