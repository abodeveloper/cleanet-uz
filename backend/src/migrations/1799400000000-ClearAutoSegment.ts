import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buyurtmasi bor eski mijozlardan ham «Arzon narx qidiruvchi» olib
 * tashlanadi (egasi 2026-12-24). U hammaga o'zi qo'yilgan edi, xodim
 * tanlagani bilan farqi saqlanmagan — egasi ataylab tanlanganlari ham
 * ketishini bilib tasdiqladi. `sifat` va `premium` — faqat xodim tanlovi,
 * tegilmaydi.
 */
export class ClearAutoSegment1799400000000 implements MigrationInterface {
  name = 'ClearAutoSegment1799400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "customers" SET "segment" = NULL WHERE "segment" = 'narx'`,
    );
  }

  public async down(): Promise<void> {
    // Kimda belgi bo'lgani saqlanmaydi — qaytarib bo'lmaydi va shart emas.
  }
}
