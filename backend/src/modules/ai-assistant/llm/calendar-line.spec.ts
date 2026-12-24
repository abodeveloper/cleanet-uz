import { calendarLine } from './calendar-line';

it('bugun, ertaga va indin — Toshkent kuni bo‘yicha', () => {
  // UTC da hali 24-dekabr, Toshkentda 25-si.
  expect(calendarLine(new Date('2026-12-24T23:36:00Z'))).toBe(
    'SANA (Toshkent): bugun 25-dekabr (juma) 2026, hozir 04:36; kecha 24-dekabr (payshanba), ertaga 26-dekabr (shanba), indinga 27-dekabr (yakshanba).',
  );
  expect(calendarLine(new Date('2026-12-30T10:00:00Z'))).toMatch(
    /indinga 1-yanvar \(juma\)/,
  );
});
