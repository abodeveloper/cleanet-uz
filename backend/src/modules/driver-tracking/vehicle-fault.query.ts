import type { EntityManager } from 'typeorm';

/**
 * Oddiy funksiyalar: `DispatchModule` (nosozlik xizmati) bu modulga tayanadi,
 * teskarisi aylana bo'lardi.
 */

/** Hozir minib bo'lmaydigan mashinalar: buzilgan yoki xavfli. */
export async function brokenVehicleIds(
  m: EntityManager,
  companyId: string,
): Promise<Set<string>> {
  const rows: { vehicle_id: string }[] = await m.query(
    `SELECT DISTINCT vehicle_id FROM vehicle_faults
      WHERE company_id = $1 AND fixed_at IS NULL AND kind <> 'minor' AND vehicle_id IS NOT NULL`,
    [companyId],
  );
  return new Set(rows.map((r) => r.vehicle_id));
}

export interface VehicleFaultView {
  id: string;
  kind: 'stuck' | 'unsafe' | 'minor';
  note: string | null;
  driverName: string | null;
  decision: 'stop' | 'return' | null;
  reportedAt: string;
}

/** Tuzalmagan nosozliklar mashina bo'yicha; og'iri birinchi. */
export async function vehicleFaults(
  m: EntityManager,
  companyId: string,
): Promise<Map<string, VehicleFaultView[]>> {
  const rows: Record<string, any>[] = await m.query(
    `SELECT f.id, f.vehicle_id, f.kind, f.note, f.decision, f.created_at, u.full_name
       FROM vehicle_faults f LEFT JOIN users u ON u.id = f.driver_id
      WHERE f.company_id = $1 AND f.fixed_at IS NULL AND f.vehicle_id IS NOT NULL
      ORDER BY (f.kind = 'minor'), f.created_at`,
    [companyId],
  );
  const out = new Map<string, VehicleFaultView[]>();
  for (const r of rows) {
    out.set(r.vehicle_id, [
      ...(out.get(r.vehicle_id) ?? []),
      {
        id: r.id,
        kind: r.kind,
        note: r.note,
        driverName: r.full_name ?? null,
        decision: r.decision,
        reportedAt: new Date(r.created_at).toISOString(),
      },
    ]);
  }
  return out;
}

/**
 * Haydovchi buzilgan mashinasidan tushdi (boshqasini oldi yoki o'z mashinasida
 * davom etadi): gilamlarni o'zi o'tkazib oladi, ish o'zida qoladi. Hamkasbi
 * hali olmagan gilamni kutmaydi.
 */
export async function leaveBrokenVehicle(
  m: EntityManager,
  companyId: string,
  driverId: string,
  nextVehicleId: string | null,
): Promise<void> {
  const rows: [{ id: string }[], number] = await m.query(
    `UPDATE vehicle_faults SET driver_freed_at = now()
      WHERE company_id = $1 AND driver_id = $2 AND fixed_at IS NULL
        AND kind <> 'minor' AND driver_freed_at IS NULL
        AND ($3::uuid IS NULL OR vehicle_id IS DISTINCT FROM $3)
      RETURNING id`,
    [companyId, driverId, nextVehicleId],
  );
  const ids = rows[0].map((r) => r.id);
  if (ids.length === 0) return;
  await m.query(
    `UPDATE cargo_handoffs SET status = 'cancelled', decided_at = now()
      WHERE fault_id = ANY($1::uuid[]) AND status = 'pending'`,
    [ids],
  );
}
