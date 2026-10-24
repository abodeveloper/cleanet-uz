import { describe, expect, it } from 'vitest';
import { formatPlate, vehicleTitle } from './plate-number';

describe('formatPlate', () => {
  it('jismoniy va yuridik shaxs formatlari', () => {
    expect(formatPlate('85A141AA')).toEqual({ region: '85', body: 'A 141 AA', text: '85 A 141 AA' });
    expect(formatPlate('01 123 abc')).toEqual({ region: '01', body: '123 ABC', text: '01 123 ABC' });
  });

  it('boshqa shakl o‘zgarmaydi, bo‘sh — null', () => {
    expect(formatPlate('D 0123')).toEqual({ region: null, body: 'D0123', text: 'D0123' });
    expect(formatPlate('')).toBeNull();
    expect(formatPlate(null)).toBeNull();
  });

  it('nom bilan', () => {
    expect(vehicleTitle({ name: 'Damas', plateNumber: '85A141AA' })).toBe('Damas · 85 A 141 AA');
    expect(vehicleTitle({ name: 'Damas', plateNumber: null })).toBe('Damas');
  });
});
