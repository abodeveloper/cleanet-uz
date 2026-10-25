import { describe, expect, it } from 'vitest';
import { splitPlaceName } from './place-name';

describe('splitPlaceName', () => {
  it('ko‘cha birinchi qatorda, qolgani ostida', () => {
    expect(splitPlaceName("Gul bog' ko'chasi, Xoncharbog' mahallasi, Navoiy shahri")).toEqual({
      primary: "Gul bog' ko'chasi",
      secondary: "Xoncharbog' mahallasi · Navoiy shahri",
    });
  });
  it('bitta qism va bo‘sh', () => {
    expect(splitPlaceName('Navoiy')).toEqual({ primary: 'Navoiy', secondary: null });
    expect(splitPlaceName(null)).toBeNull();
    expect(splitPlaceName('')).toBeNull();
  });
});
