import 'dotenv/config';
import { join } from 'path';
import { DataSource } from 'typeorm';

/**
 * TypeORM CLI (migration:generate/run/revert) uchun DataSource.
 * NestDan mustaqil ishlaydi, shuning uchun .env ni dotenv orqali yuklaydi va
 * barcha entity/migratsiyalarni glob bilan topadi.
 *
 * Muhim: bu yerda `synchronize: false` — sxema faqat migratsiyalar orqali
 * o'zgaradi (ilova ishga tushganda avtomatik emas). Deploy vaqtida
 * `npm run migration:run` chaqiriladi.
 */
export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: process.env.DB_NAME ?? 'smartwash_erp',
  entities: [join(__dirname, 'entities', '*.entity.{ts,js}')],
  // Faqat timestampli migratsiyalar — `*.spec.ts` testlari TypeORM CLI
  // tomonidan yuklanmasin (`describe is not defined`).
  migrations: [join(__dirname, 'migrations', '[0-9]*-*.{ts,js}')],
  synchronize: false,
  logging: process.env.DB_LOGGING === 'true',
});
