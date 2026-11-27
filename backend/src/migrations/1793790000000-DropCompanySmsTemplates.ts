import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kod SMS'i endi BITTA platforma shabloni (korxona nomi o'zgaruvchan qism,
 * Eskiz bilan kelishilgan 2026-11-27) — har korxonaga alohida shablon jadvali
 * kerak emas.
 */
export class DropCompanySmsTemplates1793790000000 implements MigrationInterface {
  name = 'DropCompanySmsTemplates1793790000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "company_sms_templates"`);
  }

  public async down(): Promise<void> {
    // Qaytarilmaydi: jadval faqat Eskiz holati keshi edi.
  }
}
