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
import { LedgerService } from '../src/modules/ledger/ledger.service';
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
