import { UserRole } from '../../../common/enums';
import { isActionRequest } from './assistant-actions';
import {
  parseReportRequest,
  REPORT_KINDS,
  REPORT_ROLES,
  reportsForRole,
} from './report-rules';

/** Payshanba, Toshkent 12:00. */
const now = new Date('2026-12-24T07:00:00Z');
const parse = (t: string) => parseReportRequest(t, now);

describe('o‘zi keladigan hisobot', () => {
  it.each([
    [
      'har kuni soat 19 da bugungi tushumni yubor',
      { report: 'day_result', repeat: 'daily', time: '19:00' },
    ],
    [
      'Har kuni soat 8 da ishlarimni yubor',
      { report: 'my_tasks', repeat: 'daily', time: '08:00' },
    ],
    [
      'har dushanba soat 9 da qarzdorlar ro‘yxatini yubor',
      { report: 'debtors', repeat: 'weekly', dayOffset: 4 },
    ],
    [
      'har kuni soat 20 da ertangi rejani aytib tur',
      { report: 'plan_tomorrow', repeat: 'daily', time: '20:00' },
    ],
    [
      'har kuni soat 10 da kim kelmadi xabar ber',
      { report: 'attendance', repeat: 'daily', time: '10:00' },
    ],
    [
      'har ish kuni kechikkan buyurtmalarni yubor',
      { report: 'late_orders', repeat: 'workdays', time: '09:00' },
    ],
    [
      'har oyning 1-sida hisobimni yubor',
      { report: 'my_pay', repeat: 'monthly', repeatDay: 1, dayOffset: 8 },
    ],
    [
      'Ҳар куни соат 19 да тушумни юбор',
      { report: 'day_result', repeat: 'daily', time: '19:00' },
    ],
    [
      'присылай каждый день в 19:00 выручку',
      { report: 'day_result', repeat: 'daily', time: '19:00' },
    ],
    [
      'send me the report every day at 19:00',
      { report: 'day_result', repeat: 'daily', time: '19:00' },
    ],
    [
      'пришли завтра в 8:00 мои задачи',
      { report: 'my_tasks', time: '08:00', dayOffset: 1 },
    ],
    [
      'эртага 8:00 да ишларимни юбор',
      { report: 'my_tasks', time: '08:00', dayOffset: 1 },
    ],
    [
      'ertaga soat 8 da ishlarimni yubor',
      { report: 'my_tasks', time: '08:00', dayOffset: 1 },
    ],
  ])('«%s»', (q, want) => {
    expect(parse(q)).toMatchObject(want);
    expect(isActionRequest(q)).toBe(true);
  });

  it('mavzusi noma’lum yoki kun ichidagi takror — sababi aytiladi', () => {
    expect(parse('har kuni soat 9 da ob-havoni yubor')?.report).toBeNull();
    expect(parse('har 2 soatda tushumni yubor')?.unsupportedRepeat).toBe(true);
  });

  it.each([
    'bugungi tushumni ayt',
    'ertaga nechta yetkazish bor',
    'har kuni soat 18 da kassani yopishni eslat',
    'har kuni soat 18 da tushum 1 mln dan kam bo‘lsa ayt',
    'Umidga xabar yubor: har kuni hisobot topshirsin',
    '№ 9 ga havola yubor',
    'har kuni nechta buyurtma tushadi?',
    '№ 12 tayyor bo‘lganda ayt',
  ])('«%s» — hisobot buyurtmasi emas', (q) => {
    expect(parse(q)).toBeNull();
  });

  it.each([
    ['har kuni soat 18 da tasdiq kutayotganlarni yubor', 'approvals'],
    ['har kuni soat 9 da tayyor buyurtmalarni yubor', 'ready_orders'],
    ['ҳар куни соат 9 да тайёр буюртмаларни юбор', 'ready_orders'],
    ['присылай каждый день в 9:00 готовые заказы', 'ready_orders'],
  ])('«%s» — %s', (q, kind) => {
    expect(parse(q)?.report).toBe(kind);
  });

  it('pul hisobotlari faqat pulni ko‘radigan rolda', () => {
    expect(reportsForRole(UserRole.WASHER)).toEqual(['my_tasks', 'my_pay']);
    for (const k of ['debtors', 'staff_cash'] as const) {
      expect(REPORT_ROLES[k]).not.toContain(UserRole.MANAGER);
    }
    expect(REPORT_KINDS.every((k) => REPORT_ROLES[k].length > 0)).toBe(true);
  });
});
