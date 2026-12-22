import { describe, expect, it } from 'vitest';
import {
  formatDispatchAwaitingLabel,
  formatDispatchDoneElapsed,
  formatDispatchWaitingElapsed,
  resolveWorkshopDispatchWait,
  withElapsed,
} from './workshop-dispatch-wait';

const T0 = Date.parse('2026-09-11T10:00:00.000Z');

const t = (key: string, params?: Record<string, string>) => {
  if (key === 'tasks.timing.elapsedJustNow') return 'Hozirgina';
  if (key === 'tasks.timing.elapsed') return `${params?.time}dan beri`;
  if (key === 'tasks.dispatch.waitingElapsed') return `${params?.time}dan beri kutyapti`;
  if (key === 'followUps.timeUntil.underMinute') return '1 daqiqadan kam';
  if (key === 'followUps.timeUntil.mins') return `${params?.n} daqiqa`;
  if (key === 'followUps.timeUntil.hours') return `${params?.n} soat`;
  if (key === 'followUps.timeUntil.hoursMin') {
    return `${params?.h} soat ${params?.m} daqiqa`;
  }
  return key;
};

describe('resolveWorkshopDispatchWait', () => {
  it('ikkala tomon ham bo‘sh — kutish yo‘q', () => {
    const w = resolveWorkshopDispatchWait({ nowMs: T0 });
    expect(w.staffDone).toBe(false);
    expect(w.driverDone).toBe(false);
    expect(w.waitingOn).toBeNull();
    expect(w.waitingMinutes).toBeNull();
  });

  it('haydovchi birinchi — sex kutadi, soat haydovchi bosganidan', () => {
    const driverAt = new Date(T0 - 3 * 60_000).toISOString();
    const w = resolveWorkshopDispatchWait({
      driverAt,
      nowMs: T0,
    });
    expect(w.waitingOn).toBe('staff');
    expect(w.waitingSinceAt).toBe(driverAt);
    expect(w.waitingMinutes).toBe(3);
    expect(w.driverMinutes).toBe(3);
    expect(w.staffMinutes).toBeNull();
  });

  it('sex birinchi — haydovchi kutadi, soat sex bosganidan', () => {
    const staffAt = new Date(T0 - 5 * 60_000).toISOString();
    const w = resolveWorkshopDispatchWait({
      staffAt,
      nowMs: T0,
    });
    expect(w.waitingOn).toBe('driver');
    expect(w.waitingSinceAt).toBe(staffAt);
    expect(w.waitingMinutes).toBe(5);
    expect(w.staffMinutes).toBe(5);
    expect(w.driverMinutes).toBeNull();
  });

  it('ikkala tomon tasdiqlagan — kutish yo‘q, har biri o‘z vaqtini ko‘radi', () => {
    const staffAt = new Date(T0 - 5 * 60_000).toISOString();
    const driverAt = new Date(T0 - 2 * 60_000).toISOString();
    const w = resolveWorkshopDispatchWait({
      staffAt,
      driverAt,
      nowMs: T0,
    });
    expect(w.waitingOn).toBeNull();
    expect(w.waitingMinutes).toBeNull();
    expect(w.staffMinutes).toBe(5);
    expect(w.driverMinutes).toBe(2);
  });
});

describe('withElapsed', () => {
  it('vaqt bo‘lmasa matnni o‘zgartirmaydi', () => {
    expect(withElapsed('Kutmoqda', null)).toBe('Kutmoqda');
    expect(withElapsed('Kutmoqda', undefined)).toBe('Kutmoqda');
  });

  it('vaqtni vergul bilan qo‘shadi', () => {
    expect(withElapsed('Kutmoqda', '3 daqiqadan beri')).toBe(
      'Kutmoqda, 3 daqiqadan beri',
    );
  });
});

describe('formatDispatch*Elapsed', () => {
  it('tasdiqlagan tomon — …dan beri', () => {
    expect(formatDispatchDoneElapsed(0, t)).toBe('Hozirgina');
    expect(formatDispatchDoneElapsed(3, t)).toBe('3 daqiqadan beri');
  });

  it('kutayotgan tomon — …dan beri kutyapti', () => {
    expect(formatDispatchWaitingElapsed(3, t)).toBe('3 daqiqadan beri kutyapti');
  });

  it('kutish tugmasi — asosiy matn + vaqt', () => {
    const since = new Date(T0 - 2 * 60_000).toISOString();
    expect(
      formatDispatchAwaitingLabel('Sexdan berilishi kutilmoqda', since, t, T0),
    ).toBe('Sexdan berilishi kutilmoqda, 2 daqiqadan beri');
    expect(
      formatDispatchAwaitingLabel('Sexdan berilishi kutilmoqda', null, t, T0),
    ).toBe('Sexdan berilishi kutilmoqda');
  });
});
