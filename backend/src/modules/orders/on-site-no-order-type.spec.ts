import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { OrderFulfillmentMode, OrderType } from '../../common/enums';
import {
  computePromisedAt,
  onSiteVisitPromise,
} from '../../common/utils/promise-deadline.util';
import { resolveAllTimings } from '../../common/settings/timing-rules';

/**
 * Drift-guard: JOYIDA YUVISHDA TUR HAM, SHOSHILINCH HAM YO'Q.
 *
 * Standart/tezkor — buyum sexga ketganda mijozga aytiladigan MUDDAT;
 * shoshilinch — NAVBATDAGI o'rin. Joyida yuvishda buyum hech qayerga
 * ketmaydi va navbat ham yo'q: yuvuvchi belgilangan vaqtda manzilga boradi.
 * Mijoz bilan kelishiladigan yagona vaqt — TASHRIF, ustuvorlik ham o'sha.
 *
 * Bu qoida bir joyda unutilsa jimgina buziladi: bitta `?? OrderType.STANDARD`
 * yoki `Boolean(dto.isUrgent)` yetadi va joyida yuvish yana «Tezkor»/
 * «Shoshilinch» filtrlariga va hisobotlarga tushib qoladi.
 */
describe('joyida yuvish — tur, shoshilinch va muddat', () => {
  const ORDERS_DIR = __dirname;
  const SERVICE = readdirSync(ORDERS_DIR)
    .filter((f) => f.endsWith('.service.ts'))
    .map((f) => readFileSync(join(ORDERS_DIR, f), 'utf8'))
    .join('\n');

  it('buyurtma yaratishda joyida yuvishga tur yozilmaydi', () => {
    // `isOnSite ? null : ...` — soxta `standard` emas.
    expect(SERVICE).toMatch(
      /orderType:\s*isOnSite\s*\?\s*null\s*:\s*\(?dto\.orderType/,
    );
  });

  it('buyurtma yaratishda joyida yuvish shoshilinch bo‘lmaydi', () => {
    expect(SERVICE).toMatch(/isUrgent:\s*!isOnSite\s*&&\s*Boolean\(dto\.isUrgent\)/);
  });

  it('shoshilinchga olish endpointi joyida yuvishni rad etadi', () => {
    // Menyuni yashirish himoya emas: qaror serverda.
    expect(SERVICE).toMatch(
      /Joyida yuvishda shoshilinch yo.q — tashrif vaqtini oldinga suring/,
    );
  });

  it('joyida yuvish vazifasi ro‘yxatida tur/shoshilinch yuborilmaydi', () => {
    const onSite = readFileSync(
      join(ORDERS_DIR, 'order-on-site.service.ts'),
      'utf8',
    );
    expect(onSite).not.toMatch(/orderType:\s*order\.orderType/);
    expect(onSite).not.toMatch(/isUrgent:\s*order\.isUrgent/);
  });

  it('joyida yuvish navbati — TASHRIF VAQTI bo‘yicha', () => {
    // `queueRank` (shoshilinch → tezkor → standart) bu yerda hech narsani
    // ajratmaydi; chaqirilsa ro'yxat jimgina `createdAt` ga tushib qolardi.
    const onSite = readFileSync(
      join(ORDERS_DIR, 'order-on-site.service.ts'),
      'utf8',
    );
    expect(onSite).not.toContain('applyQueueRankOrder');
    expect(onSite).toMatch(/orderBy\(\s*'order\.onSiteScheduledAt'/);
  });

  it('admin tahririda joyida yuvishga tur/muddat berib bo‘lmaydi', () => {
    // Jimgina e'tiborsiz qoldirilsa admin «saqladim» deb o'ylab qolardi.
    expect(SERVICE).toMatch(/isOnSite\s*&&\s*dto\.orderType\s*!==\s*undefined/);
    expect(SERVICE).toMatch(/isOnSite\s*&&\s*dto\.promisedAt\s*!==\s*undefined/);
  });

  it('yetib kelgan tashrif «kechikkan» deb sanalmaydi (SQL)', () => {
    // `promised_at` joyida yuvishda tashrif vaqti: yuvuvchi kelgach u
    // tabiiy ravishda o'tmishda qoladi. Filtrda hisobga olinsa, ish
    // davom etayotgan har bir buyurtma «kechikkanlar» ro'yxatini
    // to'ldirib turardi.
    const query = readFileSync(
      join(ORDERS_DIR, 'order-query.service.ts'),
      'utf8',
    );
    const sql = query.slice(query.indexOf('effectiveDeadlineSql('));
    expect(sql).toMatch(/fulfillment_mode\s*=\s*'on_site'/);
    expect(sql).toMatch(/picked_up_at IS NULL/);
  });

  it('va’da eslatmasi joyida yuvishga yuborilmaydi', () => {
    const scheduler = readFileSync(
      join(
        ORDERS_DIR,
        '../notifications/notification-scheduler.service.ts',
      ),
      'utf8',
    );
    const block = scheduler.slice(
      scheduler.indexOf('promiseDeadlineReminders'),
      scheduler.indexOf('sendPromiseReminder'),
    );
    expect(block).toMatch(
      /OrderFulfillmentMode\.ON_SITE\) continue/,
    );
  });

  it('tashrif eslatmasi `on_site_scheduled_at` ni ham so‘raydi', () => {
    // Ilgari faqat `pickup_scheduled_at` so'ralardi — joyida yuvish
    // buyurtmasi bu so'rovga hech qachon tushmasdi.
    const scheduler = readFileSync(
      join(
        ORDERS_DIR,
        '../notifications/notification-scheduler.service.ts',
      ),
      'utf8',
    );
    const block = scheduler.slice(
      scheduler.indexOf('private async pickupReminders'),
      scheduler.indexOf('private async sendPickupReminder'),
    );
    expect(block).toContain('onSiteScheduledAt: Between(now, window)');
  });

  it('va’da tashrif vaqtiga TENG va turga bog‘liq emas', () => {
    const timings = resolveAllTimings(null);
    const visit = new Date('2026-03-02T05:30:00.000Z');
    const base = {
      fulfillmentMode: OrderFulfillmentMode.ON_SITE,
      onSiteScheduledAt: visit,
      pickedUpAt: new Date('2026-03-02T05:00:00.000Z'),
    };

    for (const orderType of [null, OrderType.STANDARD, OrderType.EXPRESS]) {
      expect(computePromisedAt({ ...base, orderType }, timings)?.getTime()).toBe(
        visit.getTime(),
      );
    }
    expect(onSiteVisitPromise(base)?.getTime()).toBe(visit.getTime());
  });
});
