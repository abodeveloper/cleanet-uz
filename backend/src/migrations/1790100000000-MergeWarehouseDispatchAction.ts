import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `warehouse_place` + `dispatch_confirm` → BITTA `warehouse_dispatch`.
 *
 * Ikkalasi ham javon bilan ishlaydigan bir odamning ishi: buyumni javonga
 * qo'yadi, keyin o'sha javondan olib haydovchi yoki mijozga topshiradi.
 * Alohida bo'lgani uchun ular ajralib qolishi mumkin edi va bu yarim
 * ishlaydigan huquq berardi — odam javonga qo'ya olardi-yu, o'sha buyumni
 * berib yubora olmasdi.
 *
 * **Birlashtirish BIRLASHMA (union) bo'yicha**, kesishma emas: korxona
 * ikkovidan birortasiga ruxsat bergan bo'lsa, u odam endi ikkalasini ham
 * qila oladi. Kesishma olinsa mavjud xodimlar huquqdan ayrilar va ish
 * to'xtab qolardi.
 *
 * Rolga biriktirilgan xodim ro'yxati (`userIds`) ham birlashtiriladi.
 * Bir tomonda ro'yxat bo'lmasa («o'sha roldagi BARCHA xodim») — natija
 * ham «barchasi» bo'ladi, chunki u kengroq huquq.
 */
export class MergeWarehouseDispatchAction1790100000000
  implements MigrationInterface
{
  name = 'MergeWarehouseDispatchAction1790100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const rows: Array<{ id: string; action_permissions: unknown }> =
      await queryRunner.query(
        `SELECT "id", "action_permissions" FROM "companies"
         WHERE "action_permissions" IS NOT NULL`,
      );

    for (const row of rows) {
      const perms = row.action_permissions as Record<string, unknown> | null;
      if (!perms || typeof perms !== 'object') continue;

      const place = perms['warehouse_place'];
      const dispatch = perms['dispatch_confirm'];
      if (place === undefined && dispatch === undefined) continue;

      const merged = mergeGrants(place, dispatch);
      const next: Record<string, unknown> = { ...perms };
      delete next['warehouse_place'];
      delete next['dispatch_confirm'];
      if (merged) next['warehouse_dispatch'] = merged;

      await queryRunner.query(
        `UPDATE "companies" SET "action_permissions" = $1 WHERE "id" = $2`,
        [JSON.stringify(next), row.id],
      );
    }
  }

  /**
   * Orqaga: bitta huquq ikkalasiga NUSXALANADI. Kim qaysi huquqni
   * alohida olgani saqlanmagan — tiklab bo'lmaydi, shuning uchun ikkalasi
   * ham birlashgan ro'yxatni oladi.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    const rows: Array<{ id: string; action_permissions: unknown }> =
      await queryRunner.query(
        `SELECT "id", "action_permissions" FROM "companies"
         WHERE "action_permissions" IS NOT NULL`,
      );

    for (const row of rows) {
      const perms = row.action_permissions as Record<string, unknown> | null;
      if (!perms || typeof perms !== 'object') continue;
      const merged = perms['warehouse_dispatch'];
      if (merged === undefined) continue;

      const next: Record<string, unknown> = { ...perms };
      delete next['warehouse_dispatch'];
      next['warehouse_place'] = merged;
      next['dispatch_confirm'] = merged;

      await queryRunner.query(
        `UPDATE "companies" SET "action_permissions" = $1 WHERE "id" = $2`,
        [JSON.stringify(next), row.id],
      );
    }
  }
}

type Grant = { role: string; userIds?: string[] };

/** Saqlangan qiymatni `{role, userIds?}` ro'yxatiga keltiradi. */
function toGrants(value: unknown): Grant[] | null {
  if (value === undefined || value === null) return null;
  // Eski shakl: rollar massivi = o'sha roldagi barcha xodimlar.
  if (Array.isArray(value)) {
    return value
      .filter((role): role is string => typeof role === 'string')
      .map((role) => ({ role }));
  }
  if (typeof value === 'object') {
    const raw = (value as { grants?: unknown }).grants;
    if (!Array.isArray(raw)) return [];
    const grants: Grant[] = [];
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const role = (entry as Grant).role;
      if (typeof role !== 'string') continue;
      const userIds = (entry as Grant).userIds;
      grants.push(
        Array.isArray(userIds) && userIds.length > 0
          ? { role, userIds: [...userIds] }
          : { role },
      );
    }
    return grants;
  }
  return null;
}

function mergeGrants(a: unknown, b: unknown): { grants: Grant[] } | null {
  const left = toGrants(a);
  const right = toGrants(b);
  if (left === null && right === null) return null;

  const byRole = new Map<string, Grant>();
  for (const grant of [...(left ?? []), ...(right ?? [])]) {
    const existing = byRole.get(grant.role);
    if (!existing) {
      byRole.set(grant.role, { ...grant });
      continue;
    }
    // Bir tomonda ro'yxat yo'q = «barchasi», u kengroq — ro'yxat tushadi.
    if (!existing.userIds || !grant.userIds) {
      byRole.set(grant.role, { role: grant.role });
      continue;
    }
    existing.userIds = [...new Set([...existing.userIds, ...grant.userIds])];
  }

  return { grants: [...byRole.values()] };
}
