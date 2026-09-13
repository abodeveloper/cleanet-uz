import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Drift-guard: «Tayyor buyurtmalar» tab ma’nosi.
 *
 * Rejalashtirilmagan = mijoz bilan yetkazish vaqti hali kelishilmagan.
 * Rejalashtirilgan = vaqt kelishilgan (sexda turgani ham shu yerda).
 * Sexdan berish = jismoniy chiqish — alohida sahifa (`dispatch`).
 *
 * Ilgari `scheduled` faqat `workshopReleasedAt IS NOT NULL` ni olardi:
 * rejalashtirishdan keyin buyurtma «Rejalashtirilgan»da ko‘rinmasdan
 * faqat «Sexdan berish»ga tushardi — tab nomi yolg‘on edi.
 */
describe('operator-ready tablar — reja ≠ sexdan berish', () => {
  const query = readFileSync(
    join(__dirname, 'order-query.service.ts'),
    'utf8',
  );

  const countsFn = query.slice(
    query.indexOf('async getOperatorReadyCounts('),
    query.indexOf('async findOperatorReadyQueue('),
  );

  const queueFn = query.slice(
    query.indexOf('async findOperatorReadyQueue('),
    query.indexOf('  countOnSiteTasks('),
  );

  it('scheduled soni sexdan berilishni talab qilmaydi', () => {
    const scheduledBlock = countsFn.slice(
      countsFn.indexOf('// Rejalashtirilgan'),
      countsFn.indexOf('// Sexdan berish — haydovchiga'),
    );
    expect(scheduledBlock.length).toBeGreaterThan(40);
    expect(scheduledBlock).toContain('READY_FOR_DELIVERY');
    expect(scheduledBlock).not.toContain('workshopReleasedAt');
  });

  it('scheduled navbat sexdan berilishni talab qilmaydi', () => {
    const scheduledBranch = queueFn.slice(
      queueFn.indexOf('} else if (isScheduled)'),
      queueFn.indexOf('} else if (isDispatch)'),
    );
    expect(scheduledBranch.length).toBeGreaterThan(20);
    expect(scheduledBranch).not.toContain('workshopReleasedAt');
    expect(scheduledBranch).toContain('OrderLogisticsMode.DRIVER');
  });

  it('dispatch hali ham faqat sexdan berilmaganlarni oladi', () => {
    expect(countsFn).toContain('order.workshopReleasedAt IS NULL');
    const dispatchBranch = queueFn.slice(
      queueFn.indexOf('} else if (isDispatch)'),
    );
    expect(dispatchBranch).toContain('order.workshopReleasedAt IS NULL');
  });
});
