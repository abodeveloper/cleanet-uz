import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Platforma jurnalining saqlash muddati.
 *
 * Ilgari platformaning O'Z yozuvlari (obuna uzaytirildi, to'lov bekor
 * qilindi, korxona arxivlandi) mijozning `companies.audit_retention_days`
 * sozlamasi bo'yicha o'chirilardi: mijoz muddatni 30 kunga tushirsa,
 * platformaning dalili ham u bilan birga yo'q bo'lardi. Endi bu yozuvlar
 * alohida platforma sozlamasi bilan boshqariladi — standart 0 = cheksiz.
 */
export class PlatformAuditRetention1787500000000 implements MigrationInterface {
  name = 'PlatformAuditRetention1787500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "platform_audit_retention_days" integer NOT NULL DEFAULT 0
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "platform_audit_retention_days"
    `);
  }
}
