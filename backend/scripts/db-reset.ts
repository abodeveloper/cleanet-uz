/**
 * Development: barcha ish ma'lumotlarini o'chiradi va seed qayta yuklaydi.
 * Ishlatish: npm run db:reset
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { SeedService } from '../src/modules/seed/seed.service';
import { MoneyPlaceKind } from '../src/common/enums';
import { LedgerService } from '../src/modules/ledger/ledger.service';
import { MoneyPlaceResolver } from '../src/modules/ledger/money-place-resolver.service';
import { TenantContext } from '../src/common/context/tenant.context';

/** Demo korxona rahbari — seed bilan bir xil barqaror kalit. */
const DEMO_ADMIN_PHONE = '+998901234567';

async function main() {
  process.env.SEED_DATA = 'false';

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  try {
    const dataSource = app.get(DataSource);
    const sqlPath = join(__dirname, '..', 'sql', 'reset-dev-tenant-data.sql');
    const sql = readFileSync(sqlPath, 'utf8');

    // Demo korxonaning Click merchant sozlamalari qo'lda kiritiladi (kalitlar
    // Click kabinetidan) — tozalashda yo'qolmasin, yangi demo korxonaga
    // qaytarib yoziladi.
    const clickCols = [
      'click_online_enabled',
      'click_merchant_id',
      'click_service_id',
      'click_merchant_user_id',
      'click_secret_key',
    ];
    const demoCompany = `SELECT company_id FROM users WHERE phone = '${DEMO_ADMIN_PHONE}' LIMIT 1`;
    const [keptClick]: Record<string, unknown>[] = await dataSource.query(
      `SELECT ${clickCols.join(', ')} FROM companies WHERE id = (${demoCompany})`,
    );

    console.log('🗑️  Bazani tozalash...');
    await dataSource.query(sql);

    console.log('🌱 Seed ma\'lumotlarini yuklash...');
    await app.get(SeedService).seed();

    if (keptClick) {
      await dataSource.query(
        `UPDATE companies SET ${clickCols.map((c, i) => `${c} = $${i + 1}`).join(', ')} WHERE id = (${demoCompany})`,
        clickCols.map((c) => keptClick[c]),
      );
      console.log('🔑 Click sozlamalari saqlab qolindi');
    }

    // Seed ba'zi yozuvlarni (chiqim, xodim to'lovi) to'g'ridan-to'g'ri
    // jadvalga yozadi — daftarni chetlab. Shuning uchun daftar har korxona
    // uchun manba jadvallaridan QAYTA quriladi: aks holda toza demo'da ham
    // «Pul qoldiqlari» sahifasi «mos emas» deb turardi.
    console.log('📒 Daftarni manbalardan qurish...');
    const ledger = app.get(LedgerService, { strict: false });
    const companies: { id: string }[] = await dataSource.query(
      'SELECT id FROM companies',
    );
    // Demo boshlang'ich qoldiq: seed xodimlarga oylik beradi, lekin kassaga
    // kirim yozmaydi — qoldiqsiz «Rahbar kassasi» birinchi kundan manfiy
    // bo'lib turardi (haqiqiy korxonada ham xuddi shu sabab bilan kiritiladi).
    const resolver = app.get(MoneyPlaceResolver, { strict: false });
    const openings: [MoneyPlaceKind, number][] = [
      [MoneyPlaceKind.OWNER_CASH, 5_000_000],
      [MoneyPlaceKind.CASH_DRAWER, 500_000],
    ];
    for (const { id } of companies) {
      for (const [kind, amount] of openings) {
        // Rahbar kassasi ODAM bo'yicha — eng eski rahbarniki ochiladi.
        const placeId =
          kind === MoneyPlaceKind.OWNER_CASH
            ? await resolver.defaultOwnerCash(dataSource.manager, id)
            : await resolver.singleton(dataSource.manager, id, kind);
        await dataSource.query(
          `UPDATE money_places
              SET opening_balance = $1,
                  -- Birinchi pul harakatidan OLDIN: aks holda seed yozgan
                  -- oyliklar tarixda manfiy qoldiq bo'lib ko'rinardi.
                  opening_at = (
                    SELECT LEAST(
                      c.created_at,
                      COALESCE((SELECT MIN(created_at) FROM payments WHERE company_id = $2), c.created_at),
                      COALESCE((SELECT MIN(spent_at) FROM expenses WHERE company_id = $2), c.created_at),
                      COALESCE((SELECT MIN(paid_at) FROM employee_payments WHERE company_id = $2), c.created_at)
                    ) - interval '1 minute'
                    FROM companies c WHERE c.id = $2
                  )
            WHERE id = $3`,
          [amount, id, placeId],
        );
      }
    }
    for (const { id } of companies) {
      const { reconcile } = await TenantContext.run(
        { companyId: id, userId: 'system', role: 'system' },
        () => ledger.rebuild(),
      );
      if (!reconcile.ok) {
        console.warn(`   ⚠️  ${id}: daftar manbalar bilan mos kelmadi`, reconcile.checks);
      }
    }

    console.log('✅ Baza tozalandi — faqat seed ma\'lumotlari qoldi');
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error('❌ db:reset xatosi:', error);
  process.exit(1);
});
