import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  ExpensePaidBy,
  ExpenseStatus,
  PayrollPaymentType,
} from '../../common/enums';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { Expense } from '../../entities/expense.entity';

/**
 * Cho'ntak chiqimlarining QAYTARILGAN ulushini xodim to'lovlariga FIFO
 * bog'laydi.
 *
 * Nega alohida servis: taqsimot IKKI tomondan buziladi — xodimga pul
 * berilganda (payroll) va chiqimning o'zi o'zgarganda (tasdiqlash, summani
 * tuzatish, o'chirish). Ilgari u faqat payroll ichida edi, shuning uchun
 * yangi tasdiqlangan chiqim xodimda ortiqcha to'langan qoldiq turgan
 * bo'lsa ham «Qaytarilmagan» bo'lib qolaverardi.
 *
 * Hisob har safar NOLDAN qayta yig'iladi — shu sababli qaysi tomondan
 * chaqirilishidan qat'i nazar natija bir xil bo'ladi (idempotent).
 *
 * TARTIB to'lov TURIGA bo'ysunadi: «Xarajatni qaytarish» deb yozilgan
 * to'lovlar birinchi, qolganlari keyin. Ilgari tur umuman e'tiborga
 * olinmasdi va taqsimot faqat sana bo'yicha ketardi — kassir «Ish haqi
 * 500 000» deb bergan pul eng eski cho'ntak chiqimini «qaytarilgan»
 * qilib qo'yar, keyin ataylab yozilgan qaytarish esa qaytaradigan
 * narsa topmasdi. Ya'ni oyna kassirdan savol so'rab, javobini tashlab
 * yuborardi.
 *
 * Boshqa turdagi to'lovlar HAM taqsimlanadi va bu ataylab: qoldiq
 * bitta qozon, ortiqcha berilgan pul cho'ntak chiqimini ham qoplaydi.
 * Ularni butunlay chiqarib tashlansa, yetarlicha pul olgan xodimda
 * chiqim abadiy «Qaytarilmagan» bo'lib turardi.
 */
@Injectable()
export class ExpenseReimbursementService {
  async reallocate(
    manager: DataSource['manager'],
    companyId: string,
    workerId: string,
  ): Promise<void> {
    const expenses = await manager.find(Expense, {
      where: {
        companyId,
        payerId: workerId,
        paidBy: ExpensePaidBy.EMPLOYEE,
        status: ExpenseStatus.APPROVED,
      },
      order: { spentAt: 'ASC', createdAt: 'ASC' },
    });

    for (const expense of expenses) {
      expense.reimbursedAmount = '0.00';
      expense.reimbursedAt = null;
      expense.reimbursementPaymentId = null;
    }

    const rows = await manager.find(EmployeePayment, {
      where: { companyId, workerId },
      order: { paidAt: 'ASC', createdAt: 'ASC' },
    });
    // Ataylab «qaytarish» deb yozilganlari oldinda — har guruh o'z ichida
    // eskisidan yangisiga (yuqoridagi `order` saqlanadi).
    const payments = [
      ...rows.filter((p) => p.type === PayrollPaymentType.REIMBURSEMENT),
      ...rows.filter((p) => p.type !== PayrollPaymentType.REIMBURSEMENT),
    ];

    for (const payment of payments) {
      let left = Number(payment.amount);
      if (left <= 0.01) continue;

      for (const expense of expenses) {
        if (left <= 0.01) break;
        const total = Number(expense.amount);
        const already = Number(expense.reimbursedAmount) || 0;
        const need = total - already;
        if (need <= 0.01) continue;

        const take = Math.min(need, left);
        const next = already + take;
        expense.reimbursedAmount = next.toFixed(2);
        if (next >= total - 0.01) {
          expense.reimbursedAt = payment.paidAt;
          expense.reimbursementPaymentId = payment.id;
        }
        left -= take;
      }
    }

    if (expenses.length) {
      await manager.save(expenses);
    }
  }
}
