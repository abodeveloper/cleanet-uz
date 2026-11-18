import { CONFIRM_YES_RE } from './telegram-customer-flow.service';

/** Ochiq tasdiq kartasida yozma «ha» — «Yuborish» (aks holda AI qayta karta chizardi). */
describe('kartaga yozma rozilik', () => {
  it.each([
    'ha',
    'Ha, yuboring',
    'yuboring',
    'ha olib keting',
    'mayli',
    'да',
    'Отправляйте',
    'ҳа',
  ])('«%s» — yuboriladi', (t) => expect(CONFIRM_YES_RE.test(t)).toBe(true));
  it.each([
    'manzilni o‘zgartiraman',
    'ha, lekin 3 ta emas 4 ta',
    'yo‘q',
    'nechpul?',
  ])('«%s» — AI ga ketadi', (t) => expect(CONFIRM_YES_RE.test(t)).toBe(false));
});
