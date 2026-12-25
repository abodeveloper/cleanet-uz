import { collectText, debtText } from './order-status-ask';
import { isCollectAsk, isRemindersAsk, parseDebtAsk } from './quick-asks';

describe('parseDebtAsk', () => {
  it.each([
    ['Kamola Nazarovaning qarzi qancha', 'Kamola Nazarovaning'],
    ['Nilufar Saidovaning qarzi bormi?', 'Nilufar Saidovaning'],
    ['Sardor qarzdormi', 'Sardor'],
  ])('%s', (said, name) => expect(parseDebtAsk(said)).toBe(name));

  it.each([
    'jami qarz qancha',
    'Kamola qarzidan 100 ming berdi',
    'Kamola qarzini to‘ladi',
    'Kamola qarzini hammasini to‘ladi',
    'kim eng ko‘p qarzdor, unga eslatma yubor',
    'Bekzodning bizdan oylik qarzi qancha bo‘ldi shu oy',
  ])('modelga yoki buyruqqa: %s', (said) =>
    expect(parseDebtAsk(said)).toBeNull(),
  );
});

describe('isRemindersAsk', () => {
  it.each([
    'eslatmalarimni ko‘rsat',
    'qanday eslatmalarim bor?',
    'Eslatmalarim',
    'эслатмаларимни кўрсат',
  ])('%s', (said) => expect(isRemindersAsk(said)).toBe(true));
  it.each([
    'bugungi eslatmalarimni ko‘rsat',
    'eslatmalarimni o‘chir',
    'eslatma qo‘y',
    'eslatma qanday qo‘yiladi',
  ])('yo‘q: %s', (said) => expect(isRemindersAsk(said)).toBe(false));
});

describe('debtText', () => {
  it('qarz va ochiq buyurtma puli alohida', () => {
    expect(debtText('Kamola', 408000, [])).toBe(
      '**Kamolaning qarzi: 408 000 so‘m.**',
    );
    const t = debtText('Sardor', 0, [{ orderNumber: 3, due: 612000 }]);
    expect(t).toContain('qarzi yo‘q');
    expect(t).toContain('bu qarz emas');
    expect(t).toContain('- № 3: 612 000 so‘m');
  });
});

describe('haydovchi mijozdan oladigan pul', () => {
  it.each([
    'pul olishim kerakmi',
    'kimdan qancha pul olaman',
    'mijozdan pul olaymi',
    'bugun qancha pul yig‘ishim kerak',
  ])('%s', (said) => expect(isCollectAsk(said)).toBe(true));
  it.each([
    'qachon pul olaman',
    'oylik pulimni olsam bo‘ladimi',
    '№ 10 dan 204 ming pul oldim',
    'kassadan pul olishim kerakmi',
    'benzinga pul oldim',
  ])('ish haqi yoki boshqa gap: %s', (said) =>
    expect(isCollectAsk(said)).toBe(false),
  );
  it('jami va har mijoz alohida; hisoblanmagani yashirilmaydi', () => {
    const t = collectText([
      { orderNumber: 10, name: 'Otabek', total: 204000, due: 204000 },
      { orderNumber: 11, name: 'Aziza', total: 0, due: 0 },
      { orderNumber: 12, name: 'Jasur', total: 100000, due: 0 },
    ]);
    expect(t).toContain('jami 204 000 so‘m');
    expect(t).toContain('- № 11, Aziza: summa hali hisoblanmagan');
    expect(t).not.toContain('№ 12');
    expect(collectText([])).toContain('yo‘q');
  });
});
