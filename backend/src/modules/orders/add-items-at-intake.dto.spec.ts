import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AddItemsAtIntakeDto } from './dto/order.dto';

/**
 * Sex qabulida ortiqcha buyum — haydovchidagi buyum oynasi bilan bir xil
 * (egasi, 2026-12-12): qo'shimcha ishlar ham keladi. Global pipe noma'lum
 * maydonni rad etadi, shuning uchun `addons` DTO da bo'lmasa so'rov 400 edi.
 */
const opts = { whitelist: true, forbidNonWhitelisted: true };
const errorsOf = (body: object) =>
  validateSync(plainToInstance(AddItemsAtIntakeDto, body), opts);
const line = { serviceId: '11111111-1111-4111-8111-111111111111', quantity: 2 };

describe('AddItemsAtIntakeDto', () => {
  it('ishlar bilan qator qabul qilinadi', () => {
    expect(
      errorsOf({
        lines: [
          {
            ...line,
            addons: [
              { addonId: '22222222-2222-4222-8222-222222222222', count: 1 },
            ],
          },
        ],
        note: '2 ta dedi, 3 ta keldi',
      }),
    ).toEqual([]);
  });

  it('ishsiz qator ham o‘tadi; narx yuborib bo‘lmaydi', () => {
    expect(errorsOf({ lines: [line] })).toEqual([]);
    expect(
      JSON.stringify(errorsOf({ lines: [{ ...line, unitPrice: 1 }] })),
    ).toContain('unitPrice');
  });

  it('noto‘g‘ri ish rad etiladi', () => {
    expect(
      JSON.stringify(
        errorsOf({
          lines: [{ ...line, addons: [{ addonId: 'x', count: -1 }] }],
        }),
      ),
    ).toContain('addonId');
  });
});
