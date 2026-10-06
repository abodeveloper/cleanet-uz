import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kiritilgan yuzning KICHRAYTIRILGAN rasmi — rahbar kimning yuzi
 * kiritilganini ko'rib tekshira olsin. Bazada (`bytea`), `/uploads` da
 * EMAS: u yer hamma uchun ochiq. Eski izlarda rasm yo'q (NULL).
 */
export class FaceProfilePhoto1792530000000 implements MigrationInterface {
  name = 'FaceProfilePhoto1792530000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE user_face_profiles ADD COLUMN IF NOT EXISTS photo bytea NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE user_face_profiles DROP COLUMN IF EXISTS photo`,
    );
  }
}
