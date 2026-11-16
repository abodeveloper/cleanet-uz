import {
  extractOrderRef,
  extractPhoneQuery,
  extractPlateSearch,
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

  it('bir xonali raqam ham buyurtma (kichik korxona 1 dan boshlanadi)', () => {
    // Foydalanuvchining haqiqiy savoli — ilgari tanilmas edi.
    expect(extractOrderRef('1 chi buyurtma haqida tuliq malumot ber')).toBe(
      '1',
    );
    expect(extractOrderRef('3-chi buyurtmani shoshilinchga o‘tkaz')).toBe('3');
    expect(extractOrderRef('#7 ni shoshilinch qil')).toBe('7');
    expect(extractOrderRef('buyurtma 5 qayerda')).toBe('5');
  });

  it('sanoq buyurtma raqami emas', () => {
    expect(extractOrderRef('bugun 2 ta buyurtma keldi')).toBeNull();
    expect(extractOrderRef('buyurtma 5 ta bor')).toBeNull();
  });
});

describe('extractPlateSearch', () => {
  it('bo‘shliqli davlat raqamini ajratadi', () => {
    expect(
      extractPlateSearch('Men labo mashinam qayerda hozir 85 A 650 AA raqamli'),
    ).toBe('85A650AA');
  });

  it('yopiq yozuvni ham oladi', () => {
    expect(extractPlateSearch('01A123BC qayerda?')).toBe('01A123BC');
  });

  it('raqam bo‘lmasa null', () => {
    expect(extractPlateSearch('mashina qayerda')).toBeNull();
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

describe('buyurtma raqami — № belgisi bilan ham', () => {
  it('«№ 2», «№2», «#2» — hammasi buyurtma', () => {
    expect(extractOrderRef('№ 2 ni shoshilinch qil')).toBe('2');
    expect(extractOrderRef('№ 15 holati o‘zgarsa xabar ber')).toBe('15');
    expect(extractOrderRef('№7 qayerda?')).toBe('7');
    expect(extractOrderRef('#7 qayerda?')).toBe('7');
  });
});
