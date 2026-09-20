import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * To'lov guruhi ikkiga bo'lindi: `work` → `daily` + `work_only`.
 *
 * Sabab: kunlik tarif bilan «faqat ish» xodimlarining hisob QOIDASI bir xil
 * (istalgan oraliq), lekin korxonada ular boshqa-boshqa kunlarda yopiladi.
 * Bitta guruhda turganda kesishma tekshiruvi ikkalasini bitta jadvalga
 * majbur qilardi.
 *
 * Eski `work` qiymati O'CHIRILMAYDI — Postgres'da enum qiymatini olib
 * tashlash mavjud qatorlarni o'qilmas qilib qo'yadi. Mavjud yopishlar
 * o'sha qiymat bilan qolaveradi; kesishma tekshiruvi ularni ikkala yangi
 * guruh bilan ham to'qnashtiradi.
 */
export class PayGroupSplitWorkOnly1792010000000 implements MigrationInterface {
  name = 'PayGroupSplitWorkOnly1792010000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."payrolls_pay_group_enum" ADD VALUE IF NOT EXISTS 'daily'
    `);
    await queryRunner.query(`
      ALTER TYPE "public"."payrolls_pay_group_enum" ADD VALUE IF NOT EXISTS 'work_only'
    `);
  }

  public async down(): Promise<void> {
    // Enum qiymati olib tashlanmaydi — mavjud qatorlar o'qilmas bo'lib qolardi.
  }
}
