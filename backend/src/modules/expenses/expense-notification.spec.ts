import {
  EXPENSE_NOTIFICATION_TYPES,
  expenseMessageKey,
  expenseRecipients,
} from './expense-notification';
import { topicForType } from '../notifications/notification-topics';

describe('chiqim bildirishnomasi: kimga va qaysi matn', () => {
  it('tasdiq kutmoqda — tasdiqlay oladiganlarga, aktyorsiz', () => {
    expect(
      expenseRecipients('pending', {
        approverIds: ['admin', 'kassir'],
        createdById: 'kassir',
        payerId: null,
        actorId: 'kassir',
      }),
    ).toEqual(['admin']);
  });

  it('tasdiq/rad — yozgan va cho‘ntagidan to‘laganga', () => {
    expect(
      expenseRecipients('approved', {
        approverIds: ['admin'],
        createdById: 'operator',
        payerId: 'haydovchi',
        actorId: 'admin',
      }),
    ).toEqual(['operator', 'haydovchi']);
  });

  it('bir odam ikki rolda bo‘lsa xabar ikki marta bormaydi', () => {
    expect(
      expenseRecipients('rejected', {
        approverIds: [],
        createdById: 'haydovchi',
        payerId: 'haydovchi',
        actorId: 'admin',
      }),
    ).toEqual(['haydovchi']);
  });

  it('yuboriladigan odam qolmasa — bo‘sh ro‘yxat', () => {
    expect(
      expenseRecipients('approved', {
        approverIds: ['admin'],
        createdById: 'admin',
        payerId: null,
        actorId: 'admin',
      }),
    ).toEqual([]);
  });

  it('cho‘ntagidan to‘langan kutish xabari alohida matn (kimga qaytariladi)', () => {
    expect(expenseMessageKey('pending', true)).toBe('expense_pending_employee');
    expect(expenseMessageKey('pending', false)).toBe('expense_pending');
    // Natija xabarida to'lov usuli matnni o'zgartirmaydi.
    expect(expenseMessageKey('approved', true)).toBe('expense_approved');
    expect(expenseMessageKey('rejected', true)).toBe('expense_rejected');
  });
});

describe('chiqim bildirishnomasi: mavzuga bog‘langan', () => {
  /**
   * Mavzusiz tur ikki joyda o'lik qoladi: korxona uni o'chira olmaydi va
   * `maybeSendStaffTelegram` uni Telegramga umuman yubormaydi.
   */
  it.each(Object.values(EXPENSE_NOTIFICATION_TYPES))(
    '%s — «Bildirishnomalar» sozlamasidagi mavzuga tegishli',
    (type) => {
      expect(topicForType(type)).toBe('expense');
    },
  );
});
