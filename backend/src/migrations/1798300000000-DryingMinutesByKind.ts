import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bir xil 4 soat default — gilam va matras farq qiladi (egasi, 2026-12-17).
 * Avvalgi `DefaultDryingMinutes` hammaga 240 qo‘ygan edi; endi turi bo‘yicha.
 * Quriyotgan buyumlarning `dry_ready_at` ham yangi vaqtga moslanadi.
 */
export class DryingMinutesByKind1798300000000 implements MigrationInterface {
  name = 'DryingMinutesByKind1798300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE services SET drying_minutes = CASE item_kind
        WHEN 'curtain' THEN 180
        WHEN 'pillow' THEN 180
        WHEN 'blanket' THEN 300
        WHEN 'quilt' THEN 360
        WHEN 'mattress' THEN 480
        WHEN 'toy' THEN 120
        WHEN 'carpet' THEN 240
        WHEN 'car_seat' THEN 240
        WHEN 'sofa' THEN 240
        ELSE 240
      END
      WHERE drying_minutes = 240
        AND fulfillment_scope IS DISTINCT FROM 'on_site'
    `);
    await queryRunner.query(`
      UPDATE order_items i
         SET dry_ready_at = i.washed_at + (s.drying_minutes * INTERVAL '1 minute')
        FROM services s
       WHERE i.service_id = s.id
         AND i.item_status = 'washed'
         AND i.washed_at IS NOT NULL
         AND s.drying_minutes IS NOT NULL
         AND s.drying_minutes > 0
         AND i.dry_ready_at IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Oldinga: turi bo‘yicha farq; orqaga bir xil 4 soatga qaytarmaymiz.
    void queryRunner;
  }
}
