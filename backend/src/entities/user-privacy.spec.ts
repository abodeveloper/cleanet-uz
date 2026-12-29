import { getMetadataArgsStorage } from 'typeorm';
import { Order } from './order.entity';
import { User, USER_PRIVATE_FIELDS } from './user.entity';

/** Buyurtma ichidagi xodim javobga maxfiy maydonlarsiz chiqadi (2026-12-29). */
describe('xodim yozuvi boshqa javob ichida', () => {
  const operator = Object.assign(new User(), {
    id: 'u1',
    fullName: 'Dilnoza',
    phone: '+998900000000',
    passwordHash: 'xesh',
    monthlySalary: '5000000.00',
    telegramChatId: '1',
    attendanceSchedule: {},
    legacyTokensInvalidBefore: new Date(),
  });

  it('maxfiy maydonlar chiqmaydi, ism va telefon qoladi', () => {
    const json = JSON.parse(
      JSON.stringify(Object.assign(new Order(), { operator })),
    ) as { operator: Record<string, unknown> };
    for (const key of USER_PRIVATE_FIELDS) {
      expect(json.operator).not.toHaveProperty(key);
    }
    expect(json.operator).toMatchObject({
      fullName: 'Dilnoza',
      phone: '+998900000000',
    });
  });

  it('parol xeshi bazadan odatda o‘qilmaydi', () => {
    const column = getMetadataArgsStorage().columns.find(
      (c) => c.target === User && c.propertyName === 'passwordHash',
    );
    expect(column?.options.select).toBe(false);
  });
});
