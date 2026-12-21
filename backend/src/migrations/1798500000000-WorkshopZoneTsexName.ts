import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lotin yozuvida «sex» inglizcha so'z bo'lib o'qiladi — egasi 2026-12-21 da
 * «tsex» deb yozishni tanladi. Avtomatik yaratilgan tsex hududi «Sex» nomi
 * bilan saqlangan; faqat o'sha standart nom almashtiriladi — rahbar o'zi
 * yozgan nomga tegilmaydi.
 */
export class WorkshopZoneTsexName1798500000000 implements MigrationInterface {
  name = 'WorkshopZoneTsexName1798500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE vehicle_zones SET name = 'Tsex'
       WHERE kind = 'workshop' AND name = 'Sex'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE vehicle_zones SET name = 'Sex'
       WHERE kind = 'workshop' AND name = 'Tsex'
    `);
  }
}
