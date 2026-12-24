import { NotFoundException } from '@nestjs/common';
import {
  THREAD_MAX_MESSAGES,
  cleanMessages,
  firstQuestionOf,
  likePattern,
  snippetOf,
} from './assistant-thread-rules';
import { AssistantThreadsService } from './assistant-threads.service';

const user = { userId: 'u1', companyId: 'c1' } as never;

describe('AI suhbatlarini saqlash', () => {
  it('xabarlar tozalanadi: noma’lum maydon va buzuq yozuv tashlanadi, ko‘pi bilan 40 ta', () => {
    const out = cleanMessages([
      { id: 'a', role: 'user', text: 'Salom', secret: 'x' },
      { role: 'system', text: 'buzuq' },
      { role: 'assistant' },
      null,
    ]);
    expect(out).toEqual([{ id: 'a', role: 'user', text: 'Salom' }]);
    const many = Array.from({ length: 60 }, (_, i) => ({
      role: 'user',
      text: String(i),
    }));
    expect(cleanMessages(many)).toHaveLength(THREAD_MAX_MESSAGES);
    expect(cleanMessages(many)[0].text).toBe('20');
  });

  it('nom zaxirasi — birinchi savol; qidiruvda LIKE belgilari qochiriladi', () => {
    expect(
      firstQuestionOf([
        { role: 'assistant', text: 'x' },
        { role: 'user', text: '  Tushum   qancha? ' },
      ]),
    ).toBe('Tushum qancha?');
    expect(likePattern('50%_a')).toBe('%50\\%\\_a%');
  });

  it('topilgan joy: so‘z atrofi, belgilash alomatlarisiz, tutuq belgisi farqsiz', () => {
    expect(likePattern('to‘liq')).toBe("%to'liq%");
    expect(snippetOf('**Tushum** — to‘liq tahlil', "TO'LIQ")).toBe(
      'Tushum — to‘liq tahlil',
    );
    const long = snippetOf(
      `${'a '.repeat(60)}kassa${' b'.repeat(80)}`,
      'kassa',
    );
    expect(long).toMatch(/^….*kassa.*…$/);
    expect(long!.length).toBeLessThan(115);
    expect(snippetOf('boshqa gap', 'kassa')).toBeNull();
  });

  it('boshqa xodimning suhbatini id bilan bosib bo‘lmaydi', async () => {
    const repo = {
      findOne: jest
        .fn()
        .mockResolvedValue({ id: 't1', userId: 'u2', companyId: 'c1' }),
      save: jest.fn(),
      create: jest.fn((x: unknown) => x),
    };
    const svc = new AssistantThreadsService(repo as never);
    await expect(svc.save(user, 't1', { messages: [] })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('har o‘qish/yozish faqat o‘z doirasida (user + company)', async () => {
    const repo = {
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      findOne: jest.fn(),
    };
    const svc = new AssistantThreadsService(repo as never);
    await svc.rename(user, 't1', '  Kassa   savollari ');
    expect(repo.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 't1', userId: 'u1', companyId: 'c1' }),
      // Nom o'zgarishi suhbatni «Bugun» ga ko'tarmaydi.
      { title: 'Kassa savollari', updatedAt: expect.any(Function) },
    );
    await svc.remove(user, 't1');
    expect(repo.update.mock.calls[1][0]).toMatchObject({
      userId: 'u1',
      companyId: 'c1',
    });
  });
});

describe('yuklangan suhbat sanasi', () => {
  const now = new Date('2026-11-14T12:00:00Z');
  it('brauzerdagi o‘zgarish payti saqlanadi; kelajak va 30 kundan eski — yo‘q', () => {
    const { clampUpdatedAt } = jest.requireActual<
      typeof import('./assistant-threads.service')
    >('./assistant-threads.service');
    expect(clampUpdatedAt('2026-11-10T08:00:00Z', now)?.toISOString()).toBe(
      '2026-11-10T08:00:00.000Z',
    );
    expect(clampUpdatedAt('2026-11-15T08:00:00Z', now)).toBeNull();
    expect(clampUpdatedAt('2026-09-01T08:00:00Z', now)).toBeNull();
    expect(clampUpdatedAt('buzuq', now)).toBeNull();
    expect(clampUpdatedAt(undefined, now)).toBeNull();
  });
});
