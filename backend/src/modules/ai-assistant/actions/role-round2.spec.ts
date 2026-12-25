import { answerLocale } from '../llm/language-hint';
import { asksActionResult } from './card-result';
import { directCommandOf } from './direct-command';
import { parseWhen } from './action-when';
import { extractUzPhone, spokenPhoneToDigits } from './action-text.util';
import { parseCustomerMove } from './schedule-rules';
import {
  movedReminder,
  parseCallRequest,
  parseReminderRequest,
  toYou,
} from './explicit-actions';
import { parseOfficeReport } from './office-report-rules';
import { parseReportRequest } from './report-rules';
import { withoutPhantomCard } from './phantom-claim';
import { isActionRequest } from './assistant-actions';
import { parseMetricWatch } from './metric-watch-rules';
import { moneyKindOf } from './money-action-rules';

/** Ikkinchi rol sinovi (2026-12-25): haqiqiy gaplar noto'g'ri tushunilgan. */
describe('operator mijoz gapini aytib beradi — buyurtma', () => {
  it.each([
    'odam telefon qildi 3 ta gilam ertaga tushgacha obketing dedi',
    'bitta ayol zakaz berdi 2 ta ko‘rpa',
    'mijoz gilamini olib ketishimizni so‘rayapti',
    'gilamini opketinglar ekan',
    "qo'ng'iroq bo'ldi 5 ta gilam olib keting deyapti",
  ])('«%s»', (text) => {
    expect(directCommandOf(text)?.kind).toBe('create_order');
  });
  it.each([
    'mijoz gilamini obkeldi',
    'Sardor kecha zakaz berdi',
    'Kamola gilamimni qachon olib kelasiz dedi',
    '№ 6 gilamini kim obketdi',
  ])('«%s» — buyurtma emas', (text) => {
    expect(directCommandOf(text)).toBeNull();
  });
});

describe('mayda xarid — chiqim', () => {
  it.each(['qog‘oz va ruchka 45 ming', 'lampochka 30 ming', 'usta 200 ming'])(
    '«%s»',
    (text) => expect(moneyKindOf(text)).toBe('expense'),
  );
  it.each([
    'Kamola 50 ming',
    'qog‘oz qancha turadi 45 mingmi?',
    'Bekzod 300 ming olib keldi',
    'gilam narxi 45 ming',
  ])('«%s» — yo‘q', (text) => expect(moneyKindOf(text)).not.toBe('expense'));
});

it('«1 millionga yetsa ayt» — kuzatuv; «yetmasa» — kam', () => {
  expect(parseMetricWatch('tushum 1 millionga yetsa ayt')).toMatchObject({
    metric: 'revenue',
    direction: 'above',
    threshold: 1_000_000,
  });
  expect(
    parseMetricWatch('bugungi tushum 1 mln ga yetmasa xabar ber')?.direction,
  ).toBe('below');
});

describe('eslatma kartasining vaqtini tuzatish', () => {
  const NOW = new Date('2026-12-25T08:00:00Z');
  const h = [
    { role: 'user', text: "menga ertaga soat 9 da soliq to'lashni eslat" },
    { role: 'assistant', text: 'Kartani tekshiring — …' },
  ];
  it.each([
    ["yo'q 10 da eslat", '10:00'],
    ['soat 11 da', '11:00'],
    ['15:30 ga o‘zgartir', '15:30'],
  ])('«%s» — matn va kun oldingidan', (text, time) => {
    expect(movedReminder(text, h, NOW)).toMatchObject({
      time,
      dayOffset: 1,
      note: expect.stringMatching(/soliq/),
    });
  });
  it('yangi kun aytilsa — o‘sha', () => {
    expect(movedReminder('indinga soat 10 da', h, NOW)?.dayOffset).toBe(2);
  });
  it('to‘liq yangi eslatma yoki boshqa savol tegilmaydi', () => {
    expect(
      movedReminder('ertaga soat 10 da bankka borishni eslat', h, NOW),
    ).toBeNull();
    expect(movedReminder('tushum qancha', h, NOW)).toBeNull();
    expect(movedReminder('soat 11 da', [], NOW)).toBeNull();
  });
});

it('hisobot savoli «yaratildimi?» emas', () => {
  for (const q of [
    'bu yil jami nechta buyurtma bo‘ldi',
    'kechagi qo‘ng‘iroqlardan nechtasi buyurtma bo‘ldi',
    'qaysi buyurtma yaratildi kecha',
  ]) {
    expect(asksActionResult(q)).toBe(false);
  }
  expect(asksActionResult('buyurtma bo‘ldimi')).toBe(true);
});

it('javob tili savol yozuvidan, lotinda — interfeysniki', () => {
  expect(answerLocale('Сколько заказов опаздывает', 'uz-latn')).toBe('ru');
  expect(answerLocale('кто виноват', 'uz-latn')).toBe('ru');
  expect(answerLocale('Энг яхши мижозларим ким', 'uz-latn')).toBe('uz-cyrl');
  expect(answerLocale('Bugun tushum qancha', 'ru')).toBe('ru');
  expect(answerLocale('Bugun tushum qancha', 'uz-latn')).toBe('uz-latn');
  expect(answerLocale('№ 6 OK', 'uz-latn')).toBe('uz-latn');
});

describe('kartasiz javobda yolg‘on «bajardim» yo‘q', () => {
  it('«pastdagi Bajarish ni bosing» olib tashlanadi, qolgani saqlanadi', () => {
    const t = withoutPhantomCard(
      'Kuzatuv qo‘yish uchun taklif tayyor: 1 000 000 so‘m.\n- Bugungi tushum 0 so‘m.\n- Tasdiqlash uchun pastdagi «Bajarish» tugmasini bosing.',
      'uz-latn',
    );
    expect(t).toMatch(/^Karta chiqmadi/);
    expect(t).toContain('- Bugungi tushum 0 so‘m.');
    expect(t).not.toMatch(/bosing\.$/);
  });
  it.each([
    'Eslatmani ertaga 10 ga qo‘ydim.',
    '№ 6 vaqtini 13:00 ga o‘zgartirdim.',
    'Umidga xabar yubordim.',
    'Karta yangilandi: manzil Chilonzor 5.',
    'Bekzod topildi, mukofot yozish uchun tasdiq kartasi pastda chiqadi.',
    'Yo‘lga chiqqaningiz belgilandi — endi keyingi manzil ko‘rinadi.',
    'Xabaringiz rahbarga yuborildi.',
  ])('«%s» — rost emas', (text) => {
    expect(withoutPhantomCard(text, 'uz-latn')).toMatch(
      /hech narsa bajarilmadi/,
    );
  });
  it.each([
    'Shu shaklda yozsangiz, tasdiq kartasi chiqadi — «Bajarish» tugmasini bosasiz.',
    'Umid ishni boshladi, № 6 yuvilmoqda.',
    'Kassir «Pul berildi» ni bosgach chiqim o‘tadi.',
    'Bekzod vaqtni o‘zgartirdi.',
    '№ 3 buyurtma 18-dekabrda qadoqlangan, muddati yozildi.',
    'Oxirgi to‘lov 12-dekabrda qayd etildi.',
  ])('«%s» tegilmaydi', (text) => {
    expect(withoutPhantomCard(text, 'uz-latn')).toBe(text);
  });
  it('bazadan olingan «ishingiz yozildi» — rost, tegilmaydi', () => {
    const t = 'Bugun 5 ta ishingiz yozildi, haqi 60 000 so‘m.';
    expect(withoutPhantomCard(t, 'uz-latn', true)).toBe(t);
    expect(withoutPhantomCard(t, 'uz-latn')).not.toBe(t);
    // Ma'lumot bo'lsa ham «eslatma qo'ydim» — yolg'on.
    expect(withoutPhantomCard('Eslatma qo‘ydim.', 'uz-latn', true)).toMatch(
      /hech narsa bajarilmadi/,
    );
  });
  it('ko‘rsatkich kuzatuvi — amal so‘rovi', () => {
    expect(isActionRequest('tushum 1 millionga yetsa ayt')).toBe(true);
    expect(isActionRequest('tushum qancha')).toBe(false);
  });
});

describe('«ertaga 11 da» — «soat» so‘zisiz ham', () => {
  const NOW = new Date('2026-12-25T08:00:00Z');
  it.each([
    ['ertaga 11 da', '11:00', 1],
    ['indinga 15 da', '15:00', 2],
    ['dushanba kuni 9 da', '09:00', 3],
    ['ertaga 3 da', '15:00', 1],
    ['ertaga 11 larda', '11:00', 1],
  ])('«%s»', (text, time, dayOffset) => {
    expect(parseWhen(text, NOW).when).toEqual({ time, dayOffset });
  });
  it('manzil va raqam vaqt emas', () => {
    expect(parseWhen('Chilonzor 11 da turadi', NOW).when).toBeNull();
    expect(parseWhen('№ 11 da dog‘ bor', NOW).when).toBeNull();
  });
  it('qo‘ng‘iroq va eslatma', () => {
    expect(
      parseCallRequest("Kamolaga ertaga 11 da qo'ng'iroq rejala", NOW),
    ).toMatchObject({ time: '11:00', dayOffset: 1 });
    expect(
      parseReminderRequest('ertaga 10 da bankka borishni eslat', NOW),
    ).toMatchObject({ time: '10:00', dayOffset: 1, note: 'bankka borish' });
  });
});

describe('hisobot qaysi davrniki', () => {
  const NOW = new Date('2026-12-25T08:00:00Z');
  it.each([
    ['har dushanba ertalab menga hisobot yubor', 'week_result'],
    ['har oyning 1-sanasida natijani yubor', 'month_result'],
    ['har kuni soat 9 da tushumni yubor', 'yesterday_result'],
    ['har kuni soat 19 da tushumni yubor', 'day_result'],
    ['har dushanba qarzdorlarni yubor', 'debtors'],
  ])('«%s» — %s', (text, report) => {
    expect(parseReportRequest(text, NOW)?.report).toBe(report);
  });
});

it('«mashinada benzin tugadi» — idoraga xabar', () => {
  expect(parseOfficeReport('mashinada benzin tugadi')?.topic).toBe('vehicle');
  expect(parseOfficeReport('benzinga 150 ming ketdi')).toBeNull();
});

describe('so‘z bilan aytilgan telefon', () => {
  it.each([
    ["to'qson bir yuz yigirma uch qirq besh oltmish yetti", '911234567'],
    [
      'to‘qson yetti yetti yuz yetmish yetti o‘n ikki o‘ttiz to‘rt',
      '977771234',
    ],
    ['ellik besh besh yuz nol besh yigirma', '555000520'],
    ['тўқсон уч беш юз йигирма икки етмиш олти қирқ', '935227640'],
  ])('«%s»', (said, digits) => {
    const text = spokenPhoneToDigits(`${said} raqamidan 3 ta gilam`);
    expect(text).toBe(`${digits} raqamidan 3 ta gilam`);
    expect(extractUzPhone(text)).not.toBeNull();
  });
  it.each([
    'ikki yuz ellik ming berdim',
    'yigirma beshta gilam',
    'soat o‘n birda',
    'to‘qson besh ming',
  ])('«%s» tegilmaydi', (said) => expect(spokenPhoneToDigits(said)).toBe(said));
});

describe('mijoz vaqtni o‘zgartirdi', () => {
  const NOW = new Date('2026-12-25T06:00:00Z');
  it('kun aytilgan', () => {
    expect(
      parseCustomerMove(
        'Aziza Olimova telefon qildi ertaga emas shanba kuni kelinglar deyapti',
        NOW,
      )?.window?.at.toISOString(),
    ).toBe('2026-12-25T19:00:00.000Z');
    expect(
      parseCustomerMove('Kamola ertaga soat 15 da olib kelinglar dedi', NOW)
        ?.window,
    ).toMatchObject({ kind: 'exact' });
  });
  it.each([
    'Aziza qachon kelasizlar dedi',
    'Kamola keyinroq qo‘ng‘iroq qiling dedi',
    'Umid ertaga kelmaydi dedi',
  ])('«%s» — yo‘q', (said) => expect(parseCustomerMove(said, NOW)).toBeNull());
});

it('ko‘plik buyruq xodimga to‘g‘ri yetadi', () => {
  expect(toYou('ertaga erta kelishsin')).toBe('ertaga erta keling');
  expect(toYou('mashinani yuvib qo‘yishsin')).toBe('mashinani yuvib qo‘ying');
  expect(toYou('ertaga erta kelsin')).toBe('ertaga erta keling');
  expect(toYou('gilam tushsin')).toBe('gilam tushing');
  expect(toYou('tayyor bo‘lsin')).toBe('tayyor bo‘lsin');
});

it('tarixdagi ichki karta belgisi javobda takrorlanmaydi', () => {
  expect(
    withoutPhantomCard(
      'Manzilni sahifada tuzatasiz.\n(Tasdiq kartasi: HALI TASDIQLANMAGAN — tugma bosilmagan)',
      'uz-latn',
    ),
  ).toBe('Manzilni sahifada tuzatasiz.');
});
