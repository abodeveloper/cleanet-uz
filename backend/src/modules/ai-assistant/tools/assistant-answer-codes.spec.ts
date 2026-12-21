import { humanizeCodes } from './assistant-answer-codes';

describe('javobdagi ichki kodlar o‘zbekcha nomga', () => {
  it('qavs ichidagi kod olib tashlanadi (nom oldida bor)', () => {
    expect(
      humanizeCodes('#2 — tsexga qabul qilinishi kutilmoqda (pending_intake).'),
    ).toBe('№\u00a02 — tsexga qabul qilinishi kutilmoqda.');
    expect(
      humanizeCodes('Hozir yuvishda (washing) turgan buyurtmalar yo‘q.'),
    ).toBe('Hozir yuvishda turgan buyurtmalar yo‘q.');
  });

  it('jadval va matndagi kod — nom bilan', () => {
    expect(
      humanizeCodes('| #2 | 02.11.2026 | pending_intake | 360 000 so‘m |'),
    ).toBe('| №\u00a02 | 02.11.2026 | tsexga qabul kutmoqda | 360 000 so‘m |');
    expect(
      humanizeCodes('Bekor qilish huquqi: company_admin, manager, operator.'),
    ).toBe('Bekor qilish huquqi: korxona rahbari, menejer, operator.');
    expect(humanizeCodes('asosiy sabab `entry_error` (kiritish xatosi)')).toBe(
      'asosiy sabab kiritish xatosi',
    );
    expect(humanizeCodes('Ruxsat: `intake_confirm`')).toBe(
      'Ruxsat: «Tsexga qabul qilish»',
    );
  });

  it('noma’lum kod va oddiy so‘zlarga tegilmaydi', () => {
    const t = 'Operator va kassir; `some_unknown` kod; washing machine';
    expect(humanizeCodes(t)).toBe(t);
  });
});

describe('bitta so‘zli holat kodi', () => {
  it('qalin yoki «holati:» dan keyin — nom bilan', () => {
    const out = humanizeCodes('Hozir #14 holati: **pending** (ochiq)');
    expect(out).not.toMatch(/pending/);
    expect(humanizeCodes('holati queued')).not.toMatch(/queued/);
    // Oddiy so'z tegilmaydi.
    expect(humanizeCodes('operator va washing haqida')).toBe(
      'operator va washing haqida',
    );
  });
});

describe('buyurtma raqami — № bilan', () => {
  it('«#12» → «№ 12», markdown sarlavha va havolaga tegilmaydi', () => {
    expect(humanizeCodes('Buyurtma #12 va **#7** kechikdi')).toBe(
      'Buyurtma № 12 va **№ 7** kechikdi',
    );
    expect(humanizeCodes('| #3 | Ali |')).toBe('| № 3 | Ali |');
    expect(humanizeCodes('## Xulosa')).toBe('## Xulosa');
    expect(humanizeCodes('/orders#12a')).toBe('/orders#12a');
  });
});
