import { OrderLifecycleStatus as S } from '../enums';
import { itemDelay } from './item-step.util';
import {
  addWorkMinutes,
  buildWorkshopPace,
  paceWork,
  stuckLimit,
  workClockOf,
  workMinutesBetween,
  type PaceSample,
} from './workshop-pace.util';

/** Toshkent vaqti bilan: 2026-12-18 — juma, 19 — shanba, 20 — yakshanba. */
const at = (day: number, time: string) =>
  new Date(`2026-12-${day}T${time}:00+05:00`);
const hours = { workStart: 9 * 60, workEnd: 18 * 60 };
const clock = workClockOf({ ...hours, workDays: [1, 2, 3, 4, 5, 6] });
const always = workClockOf({});

const sample = (n: number, over: Partial<PaceSample> = {}): PaceSample[] =>
  Array.from({ length: n }, (_, i) => ({
    itemId: `i${i}`,
    kind: 'parda',
    job: paceWork('Dazmol'),
    readyAt: at(18, '10:00'),
    startedAt: at(18, '10:50'),
    completedAt: at(18, '11:20'),
    ...over,
  }));

describe('ish vaqti', () => {
  it('tun va dam olish kuni sanalmaydi', () => {
    expect(workMinutesBetween(clock, at(18, '17:30'), at(19, '09:10'))).toBe(
      40,
    );
    // Shanba kechqurundan dushanba ertalabgacha — yakshanba ish kuni emas.
    expect(workMinutesBetween(clock, at(19, '17:00'), at(21, '10:00'))).toBe(
      120,
    );
    expect(workMinutesBetween(clock, at(18, '20:00'), at(18, '23:00'))).toBe(0);
    expect(workMinutesBetween(clock, at(18, '12:00'), at(18, '11:00'))).toBe(0);
  });

  it('korxona ish vaqtini kiritmagan bo‘lsa hamma soat sanaladi', () => {
    expect(workMinutesBetween(always, at(18, '17:30'), at(19, '09:30'))).toBe(
      16 * 60,
    );
    // Faqat ish kunlari kiritilgan: kun to'liq, yakshanba yo'q.
    const days = workClockOf({ workDays: [1, 2, 3, 4, 5, 6] });
    expect(workMinutesBetween(days, at(19, '22:00'), at(21, '02:00'))).toBe(
      4 * 60,
    );
  });

  it('tungi smena: kechagi ish bugun ertalab ham sanaladi', () => {
    const night = workClockOf({ workStart: 20 * 60, workEnd: 6 * 60 });
    expect(workMinutesBetween(night, at(18, '19:00'), at(19, '08:00'))).toBe(
      600,
    );
    expect(workMinutesBetween(night, at(19, '05:00'), at(19, '07:00'))).toBe(
      60,
    );
  });

  it('ish daqiqasini qo‘shish — sanashning teskarisi', () => {
    expect(addWorkMinutes(clock, at(18, '17:30'), 40)).toEqual(at(19, '09:10'));
    expect(addWorkMinutes(clock, at(19, '17:00'), 120)).toEqual(
      at(21, '10:00'),
    );
    expect(addWorkMinutes(clock, at(20, '12:00'), 30)).toEqual(at(21, '09:30'));
    expect(addWorkMinutes(always, at(18, '23:30'), 60)).toEqual(
      at(19, '00:30'),
    );
    expect(addWorkMinutes(clock, at(18, '12:00'), 0)).toEqual(at(18, '12:00'));
  });
});

describe('odatdagi sur’at', () => {
  const iron = paceWork('Dazmol');

  it('kam tarixda «odatda» deyilmaydi', () => {
    expect(
      buildWorkshopPace(always, sample(4)).usual('parda', iron, 'active'),
    ).toBeNull();
    const pace = buildWorkshopPace(always, sample(5));
    expect(pace.usual('parda', iron, 'active')).toBe(30);
    expect(pace.usual('parda', iron, 'waiting')).toBe(50);
    expect(pace.usual('gilam', iron, 'active')).toBeNull();
  });

  it('jamoada yuvilgan buyum bitta namuna', () => {
    const team = [...sample(2), ...sample(2), ...sample(2)];
    expect(
      buildWorkshopPace(always, team).usual('parda', iron, 'active'),
    ).toBeNull();
  });

  it('bir kecha ochiq qolgan buyum me’yorni buzmaydi', () => {
    const pace = buildWorkshopPace(always, [
      ...sample(6),
      ...sample(1, { itemId: 'forgot', completedAt: at(19, '11:00') }),
    ]);
    expect(pace.usual('parda', iron, 'active')).toBe(30);
  });

  it('chegara: ikki barobar; navbatda 3 soatdan oshmaydi', () => {
    expect(stuckLimit('active', null)).toBe(90);
    expect(stuckLimit('waiting', null)).toBe(180);
    expect(stuckLimit('active', 50)).toBe(100);
    expect(stuckLimit('active', 5)).toBe(30);
    expect(stuckLimit('active', 150)).toBe(300);
    // Doim 5 soat kutadigan navbat «odatiy» bo'lib qolmasin.
    expect(stuckLimit('waiting', 300)).toBe(180);
  });

  it('kechqurun qolgan buyum ertalab signal bermaydi, haqiqatan kutgani beradi', () => {
    const pace = buildWorkshopPace(clock, sample(5));
    const delay = (washedAt: Date, now: Date) =>
      itemDelay(
        { itemStatus: S.WASHED, washedAt, dryReadyAt: washedAt },
        { pace, kind: 'parda', work: { name: 'dazmol' }, now: now.getTime() },
      );
    const morning = delay(at(18, '17:40'), at(19, '09:20'));
    expect(morning).toMatchObject({
      stage: 'waiting',
      job: iron,
      usual: 50,
      late: false,
      minutes: 15 * 60 + 40,
    });
    expect(delay(at(18, '17:40'), at(19, '10:40'))?.late).toBe(true);
  });
});
