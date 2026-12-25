import { plainUzbek } from '../../../common/utils/uz-dialect.util';
import { UserRole } from '../../../common/enums';
import {
  actionsForRole,
  isActionRequest,
  proposalTextUz,
} from './assistant-actions';
import { parseStaffMessage, toYou } from './explicit-actions';
import { officeRoles, parseOfficeReport } from './office-report-rules';
import { parsePhoneAsk } from './phone-ask';
import { suggestionsFor } from './suggestion-roles';

describe('muammoni idoraga aytish (rol sinovi 2026-12-25)', () => {
  it.each([
    ['Mashinam buzildi', 'vehicle'],
    ['balonim teshildi', 'vehicle'],
    ['Мошинам бузилди', 'vehicle'],
    ['машина сломалась', 'vehicle'],
    ["Mijoz uyida yo'q nima qilay", 'customer_absent'],
    ['mijoz telefonni ko‘tarmayapti', 'customer_absent'],
    ['№ 10 mijozi eshikni ochmayapti', 'customer_absent'],
    ['ertaga ishga kela olmayman', 'absence'],
    ['kasalman', 'absence'],
    ['probkadaman, kechikyapman', 'late'],
    ['gilam yirtilib qoldi', 'item'],
    ['№ 6 gilami topilmayapti', 'item'],
    ['shampun tugadi', 'equipment'],
    ['svet o‘chdi', 'equipment'],
  ])('«%s» — %s', (text, topic) => {
    expect(parseOfficeReport(text)?.topic).toBe(topic);
  });

  it.each([
    'Mashina buzilsa nima qilaman?',
    'Mijoz uyida bo‘lmasa nima qilaman',
    'Hozir nima yuvay',
    'Mijoz naqd pul berdi nima qilaman',
    'Bugun nechta gilam yuvdim',
    'Mashinam qayerda',
    'Kim ishga kelmadi',
    'kechikkan buyurtmalar',
    'Benzinga 150 ming ketdi',
  ])('«%s» — xabar emas', (text) => {
    expect(parseOfficeReport(text)).toBeNull();
  });

  it('savol qismi xabarga tushmaydi, buyurtma raqami bog‘lanadi', () => {
    expect(parseOfficeReport("№ 10 mijozi uyida yo'q, nima qilay?")).toEqual({
      topic: 'customer_absent',
      to: 'office',
      text: "№ 10 mijozi uyida yo'q",
      orderRef: '10',
    });
  });

  it('«rahbarga ayt: …» — aynan kimga aytilgani', () => {
    const r = parseOfficeReport('Rahbarga ayt: ertaga yangi shlang kerak');
    expect(r).toMatchObject({ topic: 'message', to: 'owner' });
    expect(r?.text).toBe('ertaga yangi shlang kerak');
    expect(isActionRequest('Operatorga ayt mijoz kutyapti')).toBe(true);
    expect(officeRoles({ topic: 'message', to: 'owner' })).toEqual([
      [UserRole.COMPANY_ADMIN],
    ]);
    // Mijoz masalasi — avval operator, u bo'lmasa rahbar.
    expect(
      officeRoles({ topic: 'customer_absent', to: 'office' })[0],
    ).toContain(UserRole.OPERATOR);
  });

  it('hamma xodimda bor, rahbarda yo‘q; dala xodimi hamkasbga yoza olmaydi', () => {
    for (const r of [UserRole.DRIVER, UserRole.WASHER, UserRole.PACKAGER]) {
      expect(actionsForRole(r)).toContain('tell_office');
      expect(actionsForRole(r)).not.toContain('message_staff');
      expect(actionsForRole(r)).toContain('record_expense');
    }
    expect(actionsForRole(UserRole.COMPANY_ADMIN)).not.toContain('tell_office');
  });

  it('kartada kimga borishi ko‘rinadi', () => {
    expect(
      proposalTextUz({
        token: '',
        type: 'tell_office',
        expiresAt: '',
        params: {
          topic: 'vehicle',
          to: 'office',
          text: 'Mashinam buzildi',
          names: ['Anvar Karimov'],
        },
      }),
    ).toBe('Idoraga xabar (Anvar Karimov): «Mashinam buzildi»');
  });
});

describe('xodimga xabar o‘ziga aytilgandek boradi', () => {
  it.each([
    ['№ 6 ni bugun tugatsin', '№ 6 ni bugun tugating'],
    ['ertaga erta kelsin', 'ertaga erta keling'],
    ['gilamlarni tozalasin.', 'gilamlarni tozalang.'],
    ['bunday qilmasin', 'bunday qilmang'],
    ['hammasi tayyor bo‘lsin', 'hammasi tayyor bo‘lsin'],
    ['pulni topshirdimi', 'pulni topshirdimi'],
  ])('«%s» → «%s»', (said, want) => {
    expect(toYou(said)).toBe(want);
  });
  it('«Umidga ayt …» dan', () => {
    expect(parseStaffMessage('Umidga ayt № 6 ni bugun tugatsin')?.text).toBe(
      '№ 6 ni bugun tugating',
    );
  });
});

describe('telefon so‘rash', () => {
  it.each([
    ['Dilnoza Karimovaning telefonini ber', 2],
    ['Bekzodning raqami qancha', 1],
    ['telefonini ber', 0],
    ['№ 2 mijozining telefoni', 0],
    ['Умиднинг телефони керак', 1],
  ])('«%s»', (text, tokens) => {
    expect(parsePhoneAsk(text)?.tokens).toHaveLength(tokens);
  });
  it.each([
    'raqami xato',
    'buyurtma raqami nechi',
    'telefon raqamini o‘zgartir',
    'yangi mijoz telefoni 90 123 45 67',
    'Telefon orqali nechta buyurtma tushdi bu oyda umuman olganda',
    'telefon',
    'mijozga telefoniga sms yubor',
  ])('«%s» — bu boshqa ish', (text) => {
    expect(parsePhoneAsk(text)).toBeNull();
  });
});

describe('taklif tugmalari rolga mos', () => {
  const LIST = [
    '№ 6 ni shoshilinch qil',
    '№ 10 ni ertaga soat 15 ga ko‘chir',
    'Mashinamdagi № 8 ni tsexga topshirdim',
    'Mijozga qo‘ng‘iroqni rejalashtir',
    'Bugun nechta yuvdim?',
    'Navbatimda nima bor?',
  ];
  it('yuvuvchiga faqat savollar, rahbarga amallar ham', () => {
    expect(suggestionsFor(LIST, UserRole.WASHER)).toEqual([
      'Bugun nechta yuvdim?',
      'Navbatimda nima bor?',
    ]);
    const admin = suggestionsFor(LIST, UserRole.COMPANY_ADMIN);
    expect(admin).toContain('№ 6 ni shoshilinch qil');
    expect(admin).toContain('№ 10 ni ertaga soat 15 ga ko‘chir');
    expect(admin).not.toContain('Mashinamdagi № 8 ni tsexga topshirdim');
  });
});

describe('sheva: muammo baribir idoraga yetadi', () => {
  it.each([
    ['moshin buzulib qoldi, yolda qoldim', 'vehicle'],
    ['shampun qomadi', 'equipment'],
    ['klient uyida yogakan nima qivoray', 'customer_absent'],
    ['ertan chiqomiman ishga, mazam yoq', 'absence'],
  ])('%s', (said, topic) =>
    expect(parseOfficeReport(plainUzbek(said))?.topic).toBe(topic),
  );
});

describe('mijoz so‘zisiz va yorliq', () => {
  it.each([
    ['u uyida yo‘q ekan', 'customer_absent'],
    ['uyida hech kim yo‘q', 'customer_absent'],
    ['yorlig‘i yo‘q nima qilay', 'item'],
    ['yorliq tushib qolibdi', 'item'],
  ])('%s', (said, topic) => expect(parseOfficeReport(said)?.topic).toBe(topic));
  it('savol — xabar emas', () => {
    expect(parseOfficeReport('uyida yo‘q bo‘lsa nima qilaman')).toBeNull();
  });
});
