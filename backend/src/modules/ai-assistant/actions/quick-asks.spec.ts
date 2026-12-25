import { debtText } from './order-status-ask';
import { isRemindersAsk, parseDebtAsk } from './quick-asks';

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
