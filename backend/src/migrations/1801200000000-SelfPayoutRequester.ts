import { MigrationInterface, QueryRunner } from 'typeorm';

/** Kassir boshqa kassirga pul so'raganda so'ragan odam oluvchidan boshqa bo'ladi. */
export class SelfPayoutRequester1801200000000 implements MigrationInterface {
  name = 'SelfPayoutRequester1801200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "self_payout_requests" ADD COLUMN IF NOT EXISTS "requested_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL`,
    );
    // Shu kungacha hamma so'rovni oluvchining o'zi yozgan.
    await queryRunner.query(
      `UPDATE "self_payout_requests" SET "requested_by_id" = "worker_id" WHERE "requested_by_id" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "self_payout_requests" DROP COLUMN IF EXISTS "requested_by_id"`,
    );
  }
}
