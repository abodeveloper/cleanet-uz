import { describe, expect, it } from 'vitest';
import {
  countsByPosition,
  positionChoices,
  positionKey,
  roleFromPosition,
  togglePositionChoice,
} from './position';

describe('lavozim — «Tsex xodimi»', () => {
  it('yuvuvchi va qadoqlovchi bitta lavozim, qolganlari o‘zi', () => {
    expect(positionKey('washer')).toBe('workshop');
    expect(positionKey('packager')).toBe('workshop');
    expect(positionKey('driver')).toBe('driver');
  });

  it('«Tsex xodimi» qayta tanlansa asosiy ish (rol) o‘zgarmaydi', () => {
    // Rol o'zgarsa server bo'limlardagi ishlarni o'chiradi — tanlov tegmasin.
    expect(roleFromPosition('workshop', 'packager')).toBe('packager');
    expect(roleFromPosition('workshop', 'washer')).toBe('washer');
    expect(roleFromPosition('workshop', 'operator')).toBe('washer');
    expect(roleFromPosition('cashier', 'packager')).toBe('cashier');
  });

  it('sonlar lavozim bo‘yicha qo‘shiladi', () => {
    expect(countsByPosition({ washer: 3, packager: 2, driver: 1 })).toEqual({ workshop: 5, driver: 1 });
  });
});

describe('lavozim tanlovlari — davomat va AI chegarasi', () => {
  const ROLES = ['manager', 'washer', 'packager', 'driver'];

  it('bir xil saqlangan — bitta «Tsex xodimi», o‘z o‘rnida', () => {
    const out = positionChoices(ROLES, () => true);
    expect(out.map((c) => c.key)).toEqual(['manager', 'workshop', 'driver']);
    expect(out[1].roles).toEqual(['washer', 'packager']);
  });

  it('har xil saqlangan — ikki qator, hech biri yashirilmaydi', () => {
    const out = positionChoices(ROLES, () => false);
    expect(out.map((c) => [c.key, c.mixedJob])).toEqual([
      ['manager', undefined],
      ['washer', 'washer'],
      ['packager', 'packager'],
      ['driver', undefined],
    ]);
  });

  it('ro‘yxatda faqat bittasi bo‘lsa — birlashtirilmaydi', () => {
    expect(positionChoices(['washer', 'driver'], () => true).map((c) => c.key)).toEqual(['washer', 'driver']);
  });

  it('chip ikkala rolni birga yoqadi va o‘chiradi', () => {
    const shop = { key: 'workshop', roles: ['washer', 'packager'] };
    expect(togglePositionChoice(['driver'], shop)).toEqual(['driver', 'washer', 'packager']);
    expect(togglePositionChoice(['washer', 'driver', 'packager'], shop)).toEqual(['driver']);
    // Yarim yoqilgan (eski sozlama) — bosilsa ikkalasi yoqiladi.
    expect(togglePositionChoice(['washer'], shop)).toEqual(['washer', 'packager']);
  });
});
