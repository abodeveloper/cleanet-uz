import { describe, expect, it } from 'vitest';
import { countsByPosition, positionKey, roleFromPosition } from './position';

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
