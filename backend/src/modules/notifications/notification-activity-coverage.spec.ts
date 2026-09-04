import { readFileSync } from 'fs';
import { join } from 'path';
import { OrderActivityType } from '../../common/enums';

/**
 * Drift-guard: bildirishnoma routeri kutayotgan har bir buyurtma hodisasi
 * haqiqatan ham jurnalga YOZILISHI kerak.
 *
 * Nega kerak: `returned_for_rewash` va `returned_from_delivery` uchun router
 * shoxi yozilgan edi, lekin servis o'sha hodisalarni `intake_pending` deb
 * yozardi — natijada bildirishnoma hech qachon ketmasdi va tarixda mijoz
 * qabul qilmagani ko'rinmasdi. Buni faqat qo'lda o'qib topish mumkin edi.
 */
const SRC = join(__dirname, '..', '..');

function readAll(): string {
  return [
    'modules/orders/orders.service.ts',
    'modules/payments/payments.service.ts',
    'modules/payments/waiver-requests.service.ts',
  ]
    .map((rel) => readFileSync(join(SRC, rel), 'utf8'))
    .join('\n');
}

/** Servislarda `activityType: OrderActivityType.X` sifatida yoziladiganlar. */
function writtenTypes(): Set<string> {
  const src = readAll();
  const written = new Set<string>();
  for (const m of src.matchAll(/OrderActivityType\.([A-Z_]+)/g)) {
    written.add(m[1]);
  }
  return written;
}

/** Routerda `case OrderActivityType.X:` bilan kutilayotganlar. */
function handledTypes(): Set<string> {
  const src = readFileSync(
    join(SRC, 'modules/notifications/notification-router.service.ts'),
    'utf8',
  );
  const handled = new Set<string>();
  for (const m of src.matchAll(/case OrderActivityType\.([A-Z_]+)/g)) {
    handled.add(m[1]);
  }
  return handled;
}

describe('bildirishnoma routeri ↔ jurnalga yoziladigan hodisalar', () => {
  it('router kutayotgan har bir hodisa yoziladi (o‘lik shox bo‘lmasin)', () => {
    const written = writtenTypes();
    const dead = [...handledTypes()].filter((t) => !written.has(t)).sort();
    expect(dead).toEqual([]);
  });

  it('enum qiymatlari haqiqiy — router noma’lum turga ishora qilmaydi', () => {
    const known = new Set(Object.keys(OrderActivityType));
    const unknown = [...handledTypes()].filter((t) => !known.has(t)).sort();
    expect(unknown).toEqual([]);
  });
});
