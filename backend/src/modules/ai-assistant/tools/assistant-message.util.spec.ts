import {
  extractOrderRef,
  extractPhoneQuery,
  maskPhone,
  redactPii,
} from './assistant-message.util';

describe('extractOrderRef', () => {
  it('#452 ni ajratadi', () => {
    expect(extractOrderRef('#452 holati qanday?')).toBe('452');
  });

  it('buyurtma 1234 ni ajratadi', () => {
    expect(extractOrderRef('1234 raqamli buyurtma qayerda')).toBe('1234');
  });

  it('UUID ni ajratadi', () => {
    const id = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
    expect(extractOrderRef(`buyurtma ${id} holati`)).toBe(id);
  });

  it('raqam bo‘lmasa null', () => {
    expect(extractOrderRef('bugun nechta buyurtma')).toBeNull();
  });
});

describe('extractPhoneQuery / redactPii', () => {
  it('+998 ni ajratadi', () => {
    expect(extractPhoneQuery('+998 90 123 45 67 mijoz kim?')).toBe(
      '998901234567',
    );
  });

  it('9XXXXXXXX ni ajratadi', () => {
    expect(extractPhoneQuery('901234567 qarzi bormi')).toBe('901234567');
  });

  it('qisqa buyurtma raqamini telefon deb olmaydi', () => {
    expect(extractPhoneQuery('#452 holati')).toBeNull();
  });

  it('mask oxirgi 4 raqamni qoldiradi', () => {
    expect(maskPhone('+998901234567')).toBe('***4567');
  });

  it('log matnida telefonni yashiradi', () => {
    expect(redactPii('Mijoz +998901234567 qarzi')).toBe('Mijoz ***4567 qarzi');
  });
});
