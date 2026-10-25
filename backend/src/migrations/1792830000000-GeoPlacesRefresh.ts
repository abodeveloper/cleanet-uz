import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Joy nomlari yangi qoida bilan qayta olinadi: ko'cha ikki aniqlikda
 * qidiriladi (bino, keyin ko'cha), kirill nomlar lotinga o'giriladi va
 * oxirgi qism — shahar. Eski yozuvlar o'chiriladi, keyingi so'rovda yangisi.
 */
export class GeoPlacesRefresh1792830000000 implements MigrationInterface {
  name = 'GeoPlacesRefresh1792830000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "geo_places"`);
  }

  public async down(): Promise<void> {
    // Kesh — qaytariladigan narsa yo'q.
  }
}
