import { MigrationInterface, QueryRunner } from 'typeorm';
import { guessItemKind, guessItemName } from '../common/settings/service-catalog';

/**
 * Xizmat ≠ buyum: `item_name` («Gilam»), `item_kind` (rasm) va boshqa
 * tillardagi matn (`translations`). Mavjud xizmatlar bir martada nomdan
 * to'ldiriladi (avvalgi taxmin bilan AYNAN bir natija) — rahbar tuzatadi.
 */
export class ServiceItemName1793670000000 implements MigrationInterface {
  name = 'ServiceItemName1793670000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "item_name" varchar(60)`);
    await q.query(`ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "item_kind" varchar(20)`);
    await q.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "translations" jsonb NOT NULL DEFAULT '{}'`,
    );
    const rows: { id: string; name: string }[] = await q.query(
      `SELECT id, name FROM "services" WHERE item_name IS NULL OR item_kind IS NULL`,
    );
    for (const r of rows) {
      await q.query(
        `UPDATE "services" SET item_name = COALESCE(item_name, $2), item_kind = COALESCE(item_kind, $3) WHERE id = $1`,
        [r.id, (guessItemName(r.name) ?? r.name).slice(0, 60), guessItemKind(r.name)],
      );
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "services" DROP COLUMN IF EXISTS "translations"`);
    await q.query(`ALTER TABLE "services" DROP COLUMN IF EXISTS "item_kind"`);
    await q.query(`ALTER TABLE "services" DROP COLUMN IF EXISTS "item_name"`);
  }
}
