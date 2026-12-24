import { fixSpelling, isNamePart, nameForms } from './name-spelling';
import { parseCustomerMove } from './schedule-rules';
import { movedReminder } from './explicit-actions';
import { directCommandOf } from './direct-command';
import { workReportAnswer } from './work-report';
import { UserRole } from '../../../common/enums';

const NAMES = [
  'Kamola Nazarova',
  'Sardor To‘rayev',
  'Umid Qodirov',
  'Nilufar Xolmatova',
  'Jasur Aliyev',
];

describe('ism bazadagi yozuvda', () => {
  it.each([
    ['Камола Назарова', 'Kamola Nazarova'],
    ['Сардора', 'Sardor'],
    ['Умиду', 'Umid'],
    ['Умид Кодиров', 'Umid Qodirov'],
    ['Нилуфар Холматовой', 'Nilufar Xolmatova'],
    ['Камолы', 'Kamola'],
    ["Sardor To'rayev", 'Sardor To‘rayev'],
    ['Kadirov', 'Kadirov'],
  ])('«%s» — «%s»', (said, name) => {
    expect(fixSpelling(said, NAMES)).toBe(name);
  });
  it('telefon, buyurtma va boshqa ism tegilmaydi', () => {
    for (const q of ['901234567', '№ 12', 'Botir'])
      expect(fixSpelling(q, NAMES)).toBe(q);
  });
  it('lotindagi «Kamola» — «Kamol» emas; kelishik faqat kirillda', () => {
    expect(isNamePart('Kamola', 'Kamol Aliyev')).toBe(false);
    expect(nameForms('Kamola')).toEqual(['kamola']);
  });
  it('kirillda yozilgan baza ham topiladi', () => {
    expect(fixSpelling('Kamola', ['Камола Назарова'])).toBe('Камола');
  });
});

describe('rus tilida ishlaydigan xodim', () => {
  const NOW = new Date('2026-12-25T06:00:00Z');
  it('«Новый заказ»', () => {
    expect(directCommandOf('Новый заказ')?.kind).toBe('create_order');
    expect(directCommandOf('новый заказ как открыть')).toBeNull();
  });
  it('«Клиент Азиза просит приехать в субботу в 11»', () => {
    expect(
      parseCustomerMove(
        'Клиент Азиза просит приехать в субботу в 11',
        NOW,
      )?.window?.at.toISOString(),
    ).toBe('2026-12-26T06:00:00.000Z');
    expect(
      parseCustomerMove('Клиент просит перезвонить завтра в 11', NOW),
    ).toBeNull();
  });
  it('«нет, в 11» — eslatma vaqti', () => {
    const h = [
      { role: 'user', text: 'Напомни мне завтра в 10 заплатить налог' },
      { role: 'assistant', text: 'Проверьте карточку' },
    ];
    expect(movedReminder('нет, в 11', h, NOW)).toMatchObject({
      time: '11:00',
      dayOffset: 1,
    });
  });
  it.each([
    ['Я выехал', /Подтвердить выезд/],
    ['приехал', /Я на месте/],
    ['сдал в цех', /Сдать в цех/],
    ['Доставил № 10', /Hozir/],
  ])('«%s»', (said, re) => {
    expect(workReportAnswer(said, UserRole.DRIVER, 'ru')?.text).toMatch(re);
  });
});
