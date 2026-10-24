import { readdirSync, readFileSync } from 'fs';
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

/**
 * Buyurtma moduli bir necha servisga bo'lingan (sex / joyida / yetkazish...),
 * shuning uchun fayllar QO'LDA sanalmaydi — butun papka o'qiladi. Aks holda
 * yangi servis ajratilganda guard uni ko'rmay qolib, o'lik shoxni «bor» deb
 * o'tkazib yuborardi (aynan shu bir marta sodir bo'lgan).
 */
function serviceSources(module: string): string[] {
  const dir = join(SRC, module);
  return readdirSync(dir)
    .filter((f) => f.endsWith('.service.ts'))
    .map((f) => join(dir, f));
}

function readAll(): string {
  return [
    ...serviceSources('modules/orders'),
    // Yo'qotish ISHI hodisalari (`loss_case_*`) buyurtma papkasida emas:
    // tergov buyumning bosqichi emas, alohida o'q.
    ...serviceSources('modules/losses'),
    join(SRC, 'modules/payments/payments.service.ts'),
    join(SRC, 'modules/payments/waiver-requests.service.ts'),
    // Mijozning botdagi bahosi (`CUSTOMER_RATED`) — mijoz boti yozadi.
    join(SRC, 'modules/telegram-bot/customer-rating.service.ts'),
    // Haydovchi mijozga yetib keldi (`DRIVER_ARRIVED`) — joydan, tizim yozadi.
    join(SRC, 'modules/driver-tracking/order-visit.service.ts'),
  ]
    .map((abs) => readFileSync(abs, 'utf8'))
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
