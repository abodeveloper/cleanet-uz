import type { AssistantActionResult } from './assistant-actions';
import { isActionRequest } from './assistant-actions';
import type { DoneAction } from './assistant-action-use.service';
import {
  actionResultAnswer,
  cardInTalk,
  correctionOf,
  doneBlock,
  doneSummaryUz,
  resultRef,
} from './done-actions';
import { isMoveRequest } from './reminder-rules';
import { parseReschedule } from './schedule-rules';

const did = (type: string, text: string): DoneAction => ({
  id: 'x',
  type,
  text,
  at: new Date(),
});
const MOVED = did('reschedule_order', '№ 15 olib kelish vaqti: ertaga 15:00');
const DRIVER = did('assign_driver', '№ 15 ga Sardor Nematov biriktirildi');
const REMIND = did(
  'remind_me',
  'Eslatma qo‘yildi — ertaga 09:00: «soliqni to‘lash»',
);
const history = (
  state: 'done' | 'pending' | 'failed' | 'cancelled',
  text?: string,
) => [{ role: 'user' }, { role: 'assistant', cards: [{ state, text }] }];

describe('«rostdan bosdimmi?» — modelsiz aniq javob', () => {
  it.each([
    'Rostdan ham bosdimmi?',
    'Bajarildimi?',
    'tasdiqladim',
    'Tasdiqladimmi?',
    'bosdim',
    'Yaratildimi?',
    'Biriktirildimi?',
  ])('%s', (q) => {
    const say = (s: Parameters<typeof history>[0], text?: string) =>
      actionResultAnswer(q, history(s, text), [], 'uz');
    expect(say('done', DRIVER.text)).toBe(
      'Ha, tasdiqladingiz va bajarildi. № 15 ga Sardor Nematov biriktirildi',
    );
    expect(say('pending')).toMatch(/^Hali yo‘q/);
    expect(say('cancelled')).toMatch(/bekor qildingiz/);
    expect(say('failed', 'Vaqti o‘tgan.')).toBe(
      'Yo‘q, bajarilmadi: Vaqti o‘tgan. Hech narsa yozilmadi.',
    );
  });

  it('ikki kartadan biri bosilgan — ikkalasi alohida', () => {
    const r = actionResultAnswer(
      'Bajarildimi?',
      [
        {
          role: 'assistant',
          cards: [{ state: 'done', text: DRIVER.text }, { state: 'pending' }],
        },
      ],
      [],
      'uz',
    )!;
    expect(r.split('\n')).toHaveLength(2);
  });

  it('boshqa suhbatda — bazadagi oxirgi ish; boshqa narsa so‘ralsa — jim', () => {
    expect(actionResultAnswer('Bajarildimi?', [], [DRIVER], 'uz')).toMatch(
      /^Oxirgi bajargan ishingiz: № 15 ga Sardor/,
    );
    expect(
      actionResultAnswer(
        '№ 12 bekor qilindimi?',
        history('done', DRIVER.text),
        [DRIVER],
        'uz',
      ),
    ).toBeNull();
    expect(
      actionResultAnswer('Buyurtma ochildimi?', [], [REMIND], 'uz'),
    ).toBeNull();
    for (const q of [
      'Bugun nechta buyurtma ochildi?',
      'Kim biriktirildi?',
      'Umid ishni boshladimi?',
    ])
      expect(
        actionResultAnswer(q, history('done', 'x'), [DRIVER], 'uz'),
      ).toBeNull();
  });
});

describe('bajarilgan ishni tuzatish — o‘sha ishga bog‘lanadi', () => {
  it.each([
    ['yo‘q, soat 16 da', MOVED],
    ['vaqtini soat 16 ga o‘zgartir', DRIVER],
    ['ertaga ertalabga ko‘chir', DRIVER],
  ])('%s', (said, last) => {
    const c = correctionOf(said, last)!;
    expect(c).toContain('№ 15');
    expect(parseReschedule(c)?.window).toBeTruthy();
  });
  it('kun aytilmasa — oldingi kartadagi kun', () => {
    const now = new Date('2026-12-28T08:00:00Z');
    const on = (text: string, at = now) => ({ ...MOVED, text, at });
    const day = (said: string, last: DoneAction) => {
      const c = correctionOf(said, last, now);
      return c && new Date(parseReschedule(c, now)!.window!.at).toISOString();
    };
    const tomorrow = on('№ 15 olib kelish vaqti: Ertaga 16:00');
    expect(day('yo‘q, soat 17 da', tomorrow)).toBe('2026-12-29T12:00:00.000Z');
    expect(day('vaqtini soat 17 ga o‘zgartir', tomorrow)).toBe(
      '2026-12-29T12:00:00.000Z',
    );
    expect(day('yo‘q, bugun soat 17 da', tomorrow)).toBe(
      '2026-12-28T12:00:00.000Z',
    );
    expect(
      day('yo‘q, soat 17 da', on('№ 15 olib kelish vaqti: 30-dekabr 16:00')),
    ).toBe('2026-12-30T12:00:00.000Z');
    // «Ertaga» kecha aytilgan — bugunmi, ertami noma'lum: modelga qoladi.
    expect(
      day(
        'yo‘q, soat 17 da',
        on(tomorrow.text, new Date('2026-12-27T08:00:00Z')),
      ),
    ).toBeNull();
    expect(
      correctionOf('yo‘q, soat 10 da', { ...REMIND, at: now }, now),
    ).toMatch(/eslatmasini ertaga soat 10/);
  });
  it('odamni almashtirish', () => {
    expect(correctionOf('haydovchini Rustamga almashtir', MOVED)).toMatch(
      /№ 15 ga rustamni biriktir/i,
    );
    expect(correctionOf('Yo‘q, Rustamga ber', DRIVER)).toMatch(
      /№ 15 ga rustamni biriktir/i,
    );
  });
  it('tur va shoshilinch', () => {
    expect(isActionRequest(correctionOf('tezkor qil', DRIVER)!)).toBe(true);
  });
  it('eslatma vaqti — yangi eslatma emas, o‘shaning o‘zi', () => {
    const c = correctionOf('yo‘q, soat 10 da', REMIND)!;
    expect(c).toContain('soliqni to‘lash eslatmasini');
    expect(isMoveRequest(c)).toBe(true);
  });
  it.each([
    'Yana bitta buyurtma och',
    '№ 12 ni ertaga soat 15 ga ko‘chir',
    'Umidga ayt: ertaga kelsin',
    'Bugun nechta buyurtma bor?',
    'rahmat',
    'Kamolaning buyurtmasini ertaga soat 10 ga ko‘chir',
    'ertaga soat 9 da eslat: bozor',
    'bekor qil',
  ])('boshqa gapga tegilmaydi: %s', (said) => {
    expect(correctionOf(said, MOVED)).toBeNull();
    expect(correctionOf(said, undefined)).toBeNull();
  });
  it('bekor qilingan buyurtma tuzatilmaydi', () => {
    expect(
      correctionOf(
        'vaqtini soat 16 ga o‘zgartir',
        did('cancel_order', '№ 15 buyurtma bekor qilindi'),
      ),
    ).toBeNull();
  });
});

describe('HALI bosilmagan kartani tuzatish', () => {
  const now = new Date('2026-12-28T08:00:00Z');
  const turn = (cards: Parameters<typeof actionResultAnswer>[1]) => cards![0];
  const pending = turn([
    {
      role: 'assistant',
      cards: [
        {
          state: 'pending',
          type: 'reschedule_order',
          text: '№ 15 (Akrom) olib kelish vaqti: Bugun 17:00 → Ertaga 16:00. Mijozga xabar boradi',
        },
      ],
    },
  ]);
  it('yangi karta o‘sha buyurtmaga, o‘sha kunga', () => {
    const c = correctionOf(
      'yo‘q, soat 17 da',
      cardInTalk(pending, [], now),
      now,
    )!;
    expect(new Date(parseReschedule(c, now)!.window!.at).toISOString()).toBe(
      '2026-12-29T12:00:00.000Z',
    );
  });
  it('yangi buyurtma, eslatma va eski mijoz — o‘z yo‘lida', () => {
    for (const type of ['create_order_draft', 'remind_me', undefined]) {
      expect(
        cardInTalk(
          {
            role: 'assistant',
            cards: [{ state: 'pending', type, text: '№ 15' }],
          },
          [DRIVER],
        ),
      ).toBeUndefined();
    }
  });
});

describe('mazmun', () => {
  it('nima qilingani matni bilan', () => {
    const r = {
      ok: true,
      type: 'message_staff',
      staffName: 'Umid',
    } as AssistantActionResult;
    expect(doneSummaryUz(r, { text: 'ertaga keling' })).toBe(
      'Umid ga xabar yuborildi: «ertaga keling»',
    );
    expect(
      resultRef({ ok: true, type: 'remind_me', dueAt: '', alertId: 'a1' }),
    ).toBe('a1');
    expect(doneBlock([DRIVER])).toContain('№ 15 ga Sardor Nematov');
    expect(doneBlock([])).toBe('');
  });
});
