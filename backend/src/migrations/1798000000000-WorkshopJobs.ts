import { MigrationInterface, QueryRunner } from 'typeorm';
import { serviceGroupKey } from '../common/settings/service-catalog';
import { workGrant, workKey } from '../common/utils/service-addons.util';

type Row = {
  id: string;
  company_id: string;
  role: string;
  is_active: boolean;
  wash_line_ids: string[] | null;
  workshop_extra_jobs: string[] | null;
  workshop_works: string[] | null;
};
type ServiceRow = {
  company_id: string;
  name: string;
  item_name: string | null;
  wash_line_id: string | null;
  addons: { name: string; leg: string }[] | null;
};

/**
 * Sexdagi ruxsat BO'LIM × ISH bo'ldi (egasi, 2026-12-15): «Rotorda faqat
 * yuvadi, Nozikda hammasini qiladi». Ilgari bo'limlar va ishlar alohida ikki
 * ro'yxat edi va har ish xodimning hamma bo'limiga tegardi; qo'shimcha ish
 * esa faqat nomi bilan («dazmol»), buyum turisiz biriktirilardi.
 * Hozirgi ruxsatlar aynan o'zicha ko'chadi — hech kimda ish kamaymaydi.
 */
export class WorkshopJobs1798000000000 implements MigrationInterface {
  name = 'WorkshopJobs1798000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "workshop_jobs" jsonb`,
    );
    const workers = (await queryRunner.query(
      `SELECT id, company_id, role, is_active, wash_line_ids, workshop_extra_jobs, workshop_works
         FROM users WHERE role IN ('washer', 'packager')`,
    )) as Row[];
    const services = (await queryRunner.query(
      `SELECT company_id, name, item_name, wash_line_id, addons
         FROM services WHERE archived_at IS NULL`,
    )) as ServiceRow[];
    for (const w of workers) {
      const lines = w.wash_line_ids ?? [];
      const extra = w.workshop_extra_jobs ?? [];
      const works = w.workshop_works ?? [];
      if (!lines.length && !extra.length && !works.length) continue;
      const main = w.role === 'washer' ? 'wash' : 'pack';
      const jobs = Object.fromEntries(
        [...new Set([main, ...extra])].map((job) => [
          job,
          lines.length ? lines : 'all',
        ]),
      );
      const grants = new Set<string>();
      for (const s of services) {
        if (s.company_id !== w.company_id) continue;
        for (const a of s.addons ?? []) {
          const key = workKey(a.name);
          if (!works.includes(key)) continue;
          // Eski qoida: ish bo'lim bilan ham cheklangan, lekin bo'limida
          // boshqa biriktirilgan odam bo'lmasa — baribir unga ko'rinardi.
          const sees = (x: Row) =>
            !x.wash_line_ids?.length ||
            !s.wash_line_id ||
            x.wash_line_ids.includes(s.wash_line_id);
          const covered = workers.some(
            (x) =>
              x.is_active &&
              x.company_id === w.company_id &&
              x.workshop_works?.includes(key) &&
              sees(x),
          );
          if (sees(w) || !covered) {
            grants.add(
              workGrant(
                serviceGroupKey({ name: s.name, itemName: s.item_name }),
                a.name,
              ),
            );
          }
        }
      }
      await queryRunner.query(
        `UPDATE users SET workshop_jobs = $2, workshop_works = $3 WHERE id = $1`,
        [w.id, JSON.stringify(jobs), JSON.stringify([...grants])],
      );
    }
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "wash_line_ids", DROP COLUMN IF EXISTS "workshop_extra_jobs"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users"
         ADD COLUMN IF NOT EXISTS "wash_line_ids" jsonb NOT NULL DEFAULT '[]',
         ADD COLUMN IF NOT EXISTS "workshop_extra_jobs" jsonb NOT NULL DEFAULT '[]'`,
    );
    // Eski model bo'lim va ishni alohida saqlaydi — ikkalasining yig'indisi.
    await queryRunner.query(`
      UPDATE users SET
        wash_line_ids = CASE
          WHEN workshop_jobs->>'wash' = 'all' OR workshop_jobs->>'pack' = 'all' THEN '[]'::jsonb
          ELSE COALESCE((SELECT jsonb_agg(DISTINCT l) FROM jsonb_array_elements(
            COALESCE(workshop_jobs->'wash', '[]'::jsonb) || COALESCE(workshop_jobs->'pack', '[]'::jsonb)) l), '[]'::jsonb)
        END,
        workshop_extra_jobs = CASE
          WHEN role = 'washer' AND workshop_jobs ? 'pack' THEN '["pack"]'::jsonb
          WHEN role = 'packager' AND workshop_jobs ? 'wash' THEN '["wash"]'::jsonb
          ELSE '[]'::jsonb
        END,
        workshop_works = COALESCE((SELECT jsonb_agg(DISTINCT split_part(g, '|', 2))
          FROM jsonb_array_elements_text(workshop_works) g), '[]'::jsonb)
      WHERE workshop_jobs IS NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "workshop_jobs"`,
    );
  }
}
