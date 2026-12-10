import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * O'chirilgan joy hududiga ishora qilib qolgan buyumlar «Umumiy»ga (NULL)
 * o'tadi. Hudud o'chirilganda buyumlar ko'chirilmagan edi, ular hech bir
 * sex xaritasida ko'rinmasdi; endi `PlaceAreasService.removeArea` ularni
 * o'zi ko'chiradi — bu qadam faqat avval qolganlari uchun.
 * `down()` yo'q: qaysi hudud o'chirilganini bilib bo'lmaydi, hudud esa yo'q.
 */
export class ItemAreaOrphans1797600000000 implements MigrationInterface {
  name = 'ItemAreaOrphans1797600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [column, stage] of [
      ['intake_area_id', 'intake'],
      ['drying_area_id', 'drying'],
      ['rack_area_id', 'rack'],
    ]) {
      await queryRunner.query(`
        UPDATE "order_items" i
           SET "${column}" = NULL
          FROM "companies" c
         WHERE c.id = i.company_id
           AND i."${column}" IS NOT NULL
           AND NOT EXISTS (
             SELECT 1
               FROM jsonb_array_elements(
                      CASE WHEN jsonb_typeof(c.place_areas->'${stage}') = 'array'
                           THEN c.place_areas->'${stage}' ELSE '[]'::jsonb END
                    ) a
              WHERE a->>'id' = i."${column}"
           )`);
    }
  }

  public async down(): Promise<void> {}
}
