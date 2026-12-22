import type {
  WaitingItem,
  WorkerStarts,
} from '../../common/utils/workshop-starts.query';
import type { ItemStart } from '../../common/utils/item-start.util';
import { NotificationsService, staffLinkButton } from './notifications.service';
import {
  lateItems,
  lateReminder,
  morningReminder,
} from './workshop-start-reminder';

const at = (day: number, time: string) =>
  new Date(`2026-12-${day}T${time}:00+05:00`);
const item = (
  kindName: string,
  shortId: string,
  start: Partial<ItemStart> = {},
  over: object = {},
) =>
  ({
    kindName,
    job: 'wash',
    stepKey: 'wash',
    lineId: 'l1',
    item: { id: shortId, orderId: 'o1', shortId, order: {}, ...over },
    start: {
      group: 'today',
      deadline: at(23, '18:00'),
      startBy: at(22, '17:05'),
      exact: true,
      dryingMinutes: 1440,
      ...start,
    },
  }) as unknown as WaitingItem;
const starts = (over: Partial<WorkerStarts>) =>
  ({
    waiting: [item('Gilam', '431-1', {}, { intakeLocation: 'A qator' })],
    counts: { urgent: 1, overdue: 0, today: 4, later: 6 },
    due: 5,
    hand: [],
    lines: [{ id: 'l1', name: 'Rotor' }],
    ...over,
  }) as WorkerStarts;
const places = () => ({ intakeAreaName: 'Rotor qabuli' }) as never;

describe('ertalabki eslatma', () => {
  it('soni, birinchisi va joyi; nol guruh yozilmaydi', () => {
    const n = morningReminder('u1', starts({}), places)!;
    expect(n.title).toBe('Rotorda bugun 5 ta buyumni boshlash kerak');
    expect(n.body!.split(' · ')).toEqual([
      'Shoshilinch: 1 ta',
      'Bugun boshlash kerak: 4 ta',
      'Birinchisi: gilam 431-1, Rotor qabuli, A qator.',
    ]);
    expect(n.data).not.toHaveProperty('overdue');
    expect(n.data!.url).toBe('/workshop/line/l1/wash');
  });

  it('bir nechta bo‘lim — bo‘lim nomisiz; bugungi ish yo‘q — xabar yo‘q', () => {
    expect(morningReminder('u1', starts({ lines: [] }), places)!.title).toBe(
      'Bugun 5 ta buyumni boshlash kerak',
    );
    expect(morningReminder('u1', starts({ due: 0 }), places)).toBeNull();
  });
});

describe('kunduzgi eslatma', () => {
  const quilt = item('Ko‘rpa', '425-1');
  const vague = item('Gilam', '422-1', { exact: false });

  it('boshlash vaqtiga 2 soat qolganda, vaqti o‘tgach emas', () => {
    expect(lateItems([quilt], at(22, '14:55'))).toEqual([]);
    expect(lateItems([quilt], at(22, '15:00'))).toEqual([quilt]);
    expect(lateItems([quilt], at(22, '17:30'))).toEqual([]);
  });

  it('soat ma‘lum bo‘lmasa — 15:00 da', () => {
    expect(lateItems([vague], at(22, '14:55'))).toEqual([]);
    expect(lateItems([vague], at(22, '15:00'))).toEqual([vague]);
    expect(lateItems([vague], at(22, '18:00'))).toEqual([]);
  });

  it('keyinroq bo‘ladigani va shoshilinchi kirmaydi', () => {
    const others = [
      item('Gilam', '1-1', { group: 'later' }),
      item('Gilam', '2-1', { group: 'urgent' }),
    ];
    expect(lateItems(others, at(22, '15:00'))).toEqual([]);
  });

  it('bitta buyum: quritish soatda, muddati bilan', () => {
    const n = lateReminder('u1', [quilt], at(22, '15:00'))!;
    expect(n.title).toBe('Ko‘rpa 425-1 hali boshlanmagan');
    expect(n.body!.split(' · ')).toEqual([
      'U 24 soat quriydi.',
      'Bugun 17:00 gacha boshlanmasa, muddatiga ulgurmaydi.',
      'Tayyor bo‘lish muddati: Ertaga 18:00',
    ]);
  });

  it('soat noma‘lum — vaqt yozilmaydi', () => {
    const n = lateReminder('u1', [vague], at(22, '15:00'))!;
    expect(n.data).toMatchObject({ msg: 'workshop_start_late_day' });
    expect(n.data).not.toHaveProperty('time');
    expect(n.body).not.toMatch(/\d\d:\d\d gacha/);
  });

  it('bir nechtasi — bitta xabar, ro‘yxat bilan', () => {
    const n = lateReminder('u1', [quilt, vague], at(22, '15:00'))!;
    expect(n.title).toBe('2 ta buyum hali boshlanmagan');
    expect(n.body).toContain('Qolganlari: gilam 422-1');
  });
});

describe('Telegram', () => {
  it('ulangan xodimga matni va tugmasi bilan boradi', async () => {
    const before = process.env.FRONTEND_URL;
    process.env.FRONTEND_URL = 'https://app.example.uz';
    const dispatch = jest.fn().mockResolvedValue(undefined);
    const isEnabled = jest.fn().mockResolvedValue(true);
    const service = Object.assign(
      Object.create(NotificationsService.prototype),
      {
        settings: { isEnabled },
        userRepo: {
          findOne: () => Promise.resolve({ id: 'u1', telegramChatId: '77' }),
        },
        companyRepo: {
          findOne: () => Promise.resolve({ id: 'c1', name: 'Toza' }),
        },
        dispatcher: { dispatch },
      },
    ) as {
      maybeSendStaffTelegram(company: string, n: unknown): Promise<void>;
    };
    await service.maybeSendStaffTelegram(
      'c1',
      morningReminder('u1', starts({}), places),
    );
    process.env.FRONTEND_URL = before;
    const [[sent]] = dispatch.mock.calls;
    expect(isEnabled).toHaveBeenCalledWith('c1', 'promise', sent.channel);
    expect(sent.to).toBe('77');
    expect(sent.text).toContain('Rotorda bugun 5 ta buyumni boshlash kerak');
    expect(sent.text).toContain('Birinchisi: gilam 431-1');
    expect(JSON.stringify(sent.meta)).toContain('/workshop/line/l1/wash');
  });
});

describe('Telegram tugmasi', () => {
  const before = process.env.FRONTEND_URL;
  afterEach(() => {
    process.env.FRONTEND_URL = before;
  });
  it('faqat https manzilda', () => {
    const n = morningReminder('u1', starts({}), places)!;
    process.env.FRONTEND_URL = 'http://localhost:5173';
    expect(staffLinkButton(n)).toEqual({});
    process.env.FRONTEND_URL = 'https://app.example.uz/';
    expect(JSON.stringify(staffLinkButton(n))).toContain(
      'https://app.example.uz/workshop/line/l1/wash',
    );
  });
});
