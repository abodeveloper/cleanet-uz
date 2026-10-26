import { isSealed, openSecret, sealSecret } from './secret-box.util';

describe('secret-box', () => {
  it('shifrlaydi va ochadi', () => {
    const sealed = sealSecret('sk-ant-123', 's1');
    expect(isSealed(sealed)).toBe(true);
    expect(sealed).not.toContain('sk-ant-123');
    expect(openSecret(sealed, 's1')).toBe('sk-ant-123');
  });

  it('har safar boshqa shifr (tasodifiy iv)', () => {
    expect(sealSecret('a', 's')).not.toBe(sealSecret('a', 's'));
  });

  it('eski ochiq qiymat o‘zgarmay o‘qiladi', () => {
    expect(openSecret('AIza-plain', 's1')).toBe('AIza-plain');
    expect(openSecret(null, 's1')).toBeNull();
  });

  it('boshqa shifr kaliti bilan ochilmaydi — null, xato emas', () => {
    expect(openSecret(sealSecret('x', 's1'), 's2')).toBeNull();
  });
});
