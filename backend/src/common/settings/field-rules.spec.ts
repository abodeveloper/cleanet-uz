import {
  COMPANY_FIELDS,
  COMPANY_FIELD_CODES,
  COMPANY_FIELD_DEFAULTS,
  normalizeFieldValue,
  resolveAllFieldModes,
  resolveFieldMode,
  sanitizeFieldRules,
} from './field-rules';

const INTAKE = COMPANY_FIELDS.INTAKE_LOCATION;
const RACK = COMPANY_FIELDS.PACKAGING_RACK;

describe('maydon rejimlari', () => {
  it('defaultlar — sexdagi joy off, qolganlari majburiy', () => {
    // Sexdagi joy YANGI maydon: default off — eski oqimni majburlamasin.
    expect(COMPANY_FIELD_DEFAULTS[INTAKE]).toBe('off');
    expect(COMPANY_FIELD_DEFAULTS[COMPANY_FIELDS.DRYING_LOCATION]).toBe(
      'required',
    );
    expect(COMPANY_FIELD_DEFAULTS[RACK]).toBe('required');
    expect(COMPANY_FIELD_DEFAULTS[COMPANY_FIELDS.WAREHOUSE_LOCATION]).toBe(
      'required',
    );
  });

  it('sozlangan rejim defaultni almashtiradi', () => {
    expect(resolveFieldMode(INTAKE, { [INTAKE]: 'required' })).toBe('required');
    expect(resolveFieldMode(RACK, { [RACK]: 'off' })).toBe('off');
  });

  it('noto‘g‘ri rejim e’tiborsiz qoldiriladi', () => {
    expect(
      resolveFieldMode(INTAKE, { [INTAKE]: 'majburiy' as never }),
    ).toBe('off');
  });

  it('barcha maydonlar hisoblanadi (mijozga shu ketadi)', () => {
    const all = resolveAllFieldModes({ [INTAKE]: 'optional' });
    expect(Object.keys(all).sort()).toEqual([...COMPANY_FIELD_CODES].sort());
    expect(all[INTAKE]).toBe('optional');
    expect(all[RACK]).toBe('required');
  });
});

describe('sanitizeFieldRules', () => {
  it('noma’lum maydon va rejimni tashlaydi', () => {
    expect(
      sanitizeFieldRules({
        [INTAKE]: 'required',
        [RACK]: 'yo‘q-rejim',
        boshqa_maydon: 'off',
      }),
    ).toEqual({ [INTAKE]: 'required' });
  });

  it('obyekt bo‘lmasa bo‘sh qaytaradi', () => {
    expect(sanitizeFieldRules(null)).toEqual({});
    expect(sanitizeFieldRules('required')).toEqual({});
  });
});

describe('normalizeFieldValue', () => {
  it('o‘chirilgan rejimda qiymat saqlanmaydi', () => {
    expect(normalizeFieldValue('off', 'A-3')).toEqual({
      ok: true,
      value: null,
    });
  });

  it('ixtiyoriy rejimda bo‘sh qiymat ham o‘tadi', () => {
    expect(normalizeFieldValue('optional', '')).toEqual({
      ok: true,
      value: null,
    });
    expect(normalizeFieldValue('optional', ' A-3 ')).toEqual({
      ok: true,
      value: 'A-3',
    });
  });

  it('majburiy rejimda bo‘sh qiymat o‘tmaydi', () => {
    expect(normalizeFieldValue('required', '   ')).toEqual({
      ok: false,
      value: null,
    });
    expect(normalizeFieldValue('required', 'A-3')).toEqual({
      ok: true,
      value: 'A-3',
    });
  });

  it('50 belgidan uzun qiymat qirqiladi (ustun cheklovi)', () => {
    const long = 'x'.repeat(80);
    const result = normalizeFieldValue('required', long);
    expect(result.value).toHaveLength(50);
  });
});
