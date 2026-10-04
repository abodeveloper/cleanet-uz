import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rag'bat hisoblash usuli — faqat `flat` («butun davr eng yuqori yetilgan
 * pog'ona narxida»). `bracket` / `excess` ekrandan avvalroq olib tashlangan
 * edi, lekin eski versiyalar ularni saqlab turardi va tahrir oynasi usulni
 * o'zgartirmay qayta yozardi. Bu usullarda pog'onalar qisman QO'SHILADI,
 * ekran esa endi hamma joyda «eng yuqori pog'ona beriladi (… o'rniga)» deb
 * yozadi — ular bir-biriga zid bo'lib qolardi.
 *
 * Pul tarixi o'zgarmaydi:
 * - hisoblangan davrlar (`incentive_days.reward_mode`) tegilmaydi;
 * - «har birlik uchun» qoidada joriy versiya KELGUSI davr boshidan yangi
 *   `flat` versiya bilan almashadi (davr bo'linmaydi — rag'bat qoidasi);
 * - hali boshlanmagan versiyalar joyida `flat` ga o'tadi;
 * - «qat'iy summa» da usul hisobga umuman ta'sir qilmaydi — joyida.
 */
export class IncentiveFlatOnly1792270000000 implements MigrationInterface {
  name = 'IncentiveFlatOnly1792270000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const today = `(now() AT TIME ZONE 'Asia/Tashkent')::date`;

    // 1. Qat'iy summa — usul hisobga kirmaydi.
    await queryRunner.query(`
      UPDATE "incentive_rule_versions" v SET "reward_mode" = 'flat'
      FROM "incentive_rules" r
      WHERE r."id" = v."rule_id" AND r."reward_kind" = 'fixed'
        AND v."reward_mode" <> 'flat'`);

    // 2. Hali boshlanmagan versiyalar — joyida.
    await queryRunner.query(`
      UPDATE "incentive_rule_versions" SET "reward_mode" = 'flat'
      WHERE "reward_mode" <> 'flat' AND "cancelled_at" IS NULL
        AND "effective_from" > ${today}`);

    // 3. Ishlab turgan «har birlik uchun» qoida — kelgusi davrdan yangi versiya.
    await queryRunner.query(`
      WITH cur AS (
        SELECT DISTINCT ON (v."rule_id") v.*, r."period" AS "rule_period"
        FROM "incentive_rule_versions" v
        JOIN "incentive_rules" r ON r."id" = v."rule_id"
        WHERE v."cancelled_at" IS NULL AND v."effective_from" <= ${today}
          AND r."archived_at" IS NULL
        ORDER BY v."rule_id", v."effective_from" DESC, v."created_at" DESC
      ), due AS (
        SELECT cur.*, CASE cur."rule_period"
          WHEN 'day' THEN ${today} + 1
          WHEN 'week' THEN ${today} + (8 - EXTRACT(ISODOW FROM ${today})::int)
          ELSE (date_trunc('month', ${today}) + interval '1 month')::date
        END AS "next_from"
        FROM cur
        WHERE cur."reward_mode" <> 'flat' AND cur."active" = true
      )
      INSERT INTO "incentive_rule_versions"
        ("company_id", "rule_id", "effective_from", "active", "tiers",
         "reward_mode", "min_measure", "min_share_percent", "created_by_id")
      SELECT d."company_id", d."rule_id", d."next_from", true, d."tiers",
             'flat', d."min_measure", d."min_share_percent", NULL
      FROM due d
      WHERE NOT EXISTS (
        SELECT 1 FROM "incentive_rule_versions" f
        WHERE f."rule_id" = d."rule_id" AND f."cancelled_at" IS NULL
          AND f."effective_from" > ${today}
          AND f."effective_from" <= d."next_from"
      )`);
  }

  public async down(): Promise<void> {
    // Qaytarilmaydi: yangi versiyalar kelgusi davrdan amal qiladi va
    // ularni o'chirish kuchga kirgan shartni jimgina bekor qilardi.
  }
}
