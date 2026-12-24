import {
  dialogNote,
  estimateCalc,
  estimateSaid,
  tashkentNowText,
  type CustomerAiEstimate,
} from './customer-bot-ai-rules';

/** Jonli suhbat sinovi (2026-12-25) — takror hisob, takror savol, tun. */
describe('suhbat eslatmalari', () => {
  const user = (text: string) => ({ role: 'user', text });

  it('o‘lcham aytilgan bo‘lsa qayta so‘ralmaydi', () => {
    expect(
      dialogNote('ertaga olib keting', [user('3x4 gilam qancha')]),
    ).toMatch(/o'lchamni aytgan \(3x4\)/);
    expect(dialogNote('2x3 ham bor', [user('3x4 gilam')])).toBeNull();
    expect(dialogNote('salom', [])).toBeNull();
    // Rasm tavsifidagi son mijozning so'zi emas.
    expect(
      dialogNote('qancha', [user('🖼 Rasmda: «3x4 yozuvli gilam»')]),
    ).toBeNull();
  });
  it('narxga e’tiroz faqat TAKRORLANGANDA eslatiladi', () => {
    expect(dialogNote('juda qimmat', [user('narxi qancha')])).toBeNull();
    expect(
      dialogNote('boshqa joyda 10 ming', [user('juda qimmat ekan')]),
    ).toMatch(/TAKRORLANDI/);
  });
  it('hisob apostrof farqsiz taniladi', () => {
    const e = {
      serviceName: 'Gilam yuvish',
      unitType: 'sq_meter',
      unitPrice: 15000,
      quantity: 12,
      widthM: 3,
      lengthM: 4,
      count: 1,
      total: 180000,
    } as unknown as CustomerAiEstimate;
    const shown = estimateCalc(e, 'uz').replace(/'/g, '‘');
    expect(estimateSaid(`Narxi:\n${shown}\nYakuniy…`, e)).toBe(true);
    expect(estimateSaid('2 × 3 = 6 m² × 15 000 so‘m', e)).toBe(false);
  });
  it('tunda «bugun keling» — kun oldinda', () => {
    const now = tashkentNowText(new Date('2026-12-24T22:36:00Z'), 'uz');
    expect(dialogNote('можете сегодня приехать?', [], { now })).toMatch(/TUN/);
    expect(dialogNote('bugun kela olasizlarmi', [], { now })).toMatch(/TUN/);
    expect(
      dialogNote('bugun kelasizlarmi', [], { now, canToday: false }),
    ).toBeNull();
  });
  it('tunda «bugun kech bo‘ldi» deyilmasin', () => {
    const night = new Date('2026-12-24T22:36:00Z');
    expect(tashkentNowText(night, 'uz')).toMatch(
      /03:36 \(tun: bugungi kun endi/,
    );
    expect(tashkentNowText(new Date('2026-12-25T04:00:00Z'), 'uz')).toMatch(
      /09:00$/,
    );
  });
});
