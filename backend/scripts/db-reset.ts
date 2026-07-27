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

async function main() {
  process.env.SEED_DATA = 'false';

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  try {
    const dataSource = app.get(DataSource);
    const sqlPath = join(__dirname, '..', 'sql', 'reset-dev-tenant-data.sql');
    const sql = readFileSync(sqlPath, 'utf8');

    console.log('🗑️  Bazani tozalash...');
    await dataSource.query(sql);

    console.log('🌱 Seed ma\'lumotlarini yuklash...');
    await app.get(SeedService).seed();

    console.log('✅ Baza tozalandi — faqat seed ma\'lumotlari qoldi');
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error('❌ db:reset xatosi:', error);
  process.exit(1);
});
