import type { EntityManager } from 'typeorm';
import type {
  VehicleFaultDecision,
  VehicleFaultKind,
} from '../../entities/vehicle-fault.entity';
import type { DriverTaskStep } from './logistics-rules';

/**
 * «Mashina buzildi» — ofis nimani hal qilishi kerak. Sof hisob: taxta, xabar va
 * haydovchi ekrani bir xil sonni aytsin.
 */

export interface OpenFault {
  id: string;
  kind: VehicleFaultKind;
  driverId: string;
  vehicleId: string | null;
  vehicleName: string | null;
  plateNumber: string | null;
  note: string | null;
  lat: number | null;
  lng: number | null;
  createdAt: Date;
  stuckAt: Date | null;
  decision: VehicleFaultDecision | null;
  deskClosedAt: Date | null;
  driverFreedAt: Date | null;
  handoffs: FaultHandoff[];
}

export interface FaultHandoff {
  id: string;
  orderId: string;
  leg: 'pickup' | 'delivery';
  toDriverId: string;
  toDriverName: string;
  createdAt: Date;
  startedAt: Date | null;
  status: 'pending' | 'taken' | 'left' | 'cancelled';
  decidedAt: Date | null;
}

export type BreakdownOrder = {
  orderId: string;
  phase: 'pickup' | 'delivery';
  step: DriverTaskStep['step'];
  /** Kelishilgan kuni bugundan keyin. */
  upcoming?: boolean;
};

/** Haydovchini ishdan to'xtatib turgan nosozlik: yangi ish berilmaydi. */
export function blocksDriver(f: OpenFault): boolean {
  return f.kind !== 'minor' && !f.driverFreedAt;
}

/** Gilam JISMONAN mashinada: boshqa haydovchi yoniga borib oladi. */
export function isCargo(o: Pick<BreakdownOrder, 'phase' | 'step'>): boolean {
  return (
    o.step === 'in_van' || (o.phase === 'delivery' && o.step === 'en_route')
  );
}

/** Gilam hali mijozda yoki tsexda: tayinlash o'zgarsa bo'ldi. */
export function isAhead(o: Pick<BreakdownOrder, 'phase' | 'step'>): boolean {
  return (
    o.step === 'assigned' || (o.phase === 'pickup' && o.step === 'en_route')
  );
}

export interface BreakdownWork {
  /** Mashinada, olib ketadigan odam hali tayinlanmagan. */
  cargo: BreakdownOrder[];
  /** Mashinada, hamkasbi olishi kerak. */
  rescued: BreakdownOrder[];
  ahead: BreakdownOrder[];
  /** Oluvchiga sig'maganlar. */
  left: number;
  /** Ofis ishi qachondan beri kutyapti. */
  since: Date;
}

/**
 * `null` — ofisga ish yo'q: mashina yuradi, haydovchi boshqasiga o'tgan yoki
 * mijozlarga yangi vaqt berilgan. «Tsexga qaytsin» deyilganda gilamlar o'sha
 * mashinada qaytadi, faqat oldindagi manzillar beriladi.
 */
export function breakdownWork(
  f: OpenFault,
  orders: BreakdownOrder[],
): BreakdownWork | null {
  const returning = f.kind === 'unsafe' && f.decision === 'return';
  if (f.kind !== 'stuck' && !returning) return null;
  if (f.driverFreedAt || f.deskClosedAt) return null;
  const today = orders.filter((o) => !o.upcoming);
  const pending = new Set(
    f.handoffs
      .filter((h) => h.status === 'pending')
      .map((h) => `${h.orderId}:${h.leg}`),
  );
  const onBoard = returning ? [] : today.filter(isCargo);
  const has = (o: BreakdownOrder) => pending.has(`${o.orderId}:${o.phase}`);
  const cargo = onBoard.filter((o) => !has(o));
  const leftRows = f.handoffs.filter(
    (h) =>
      h.status === 'left' &&
      cargo.some((o) => o.orderId === h.orderId && o.phase === h.leg),
  );
  const since = leftRows.reduce(
    (max, h) => (h.decidedAt && h.decidedAt > max ? h.decidedAt : max),
    f.stuckAt ?? f.createdAt,
  );
  return {
    cargo,
    rescued: onBoard.filter(has),
    ahead: today.filter(isAhead),
    left: new Set(leftRows.map((h) => `${h.orderId}:${h.leg}`)).size,
    since,
  };
}

export async function openFaults(
  manager: EntityManager,
  companyId: string,
  driverId?: string,
): Promise<OpenFault[]> {
  const rows: Record<string, any>[] = await manager.query(
    `SELECT f.*, v.name AS vehicle_name, v.plate_number
       FROM vehicle_faults f
       LEFT JOIN vehicles v ON v.id = f.vehicle_id
      WHERE f.company_id = $1 AND f.fixed_at IS NULL
        AND ($2::uuid IS NULL OR f.driver_id = $2)
      ORDER BY f.created_at DESC`,
    [companyId, driverId ?? null],
  );
  if (rows.length === 0) return [];
  const handoffs: Record<string, any>[] = await manager.query(
    `SELECT h.*, u.full_name AS to_name
       FROM cargo_handoffs h JOIN users u ON u.id = h.to_driver_id
      WHERE h.company_id = $1 AND h.fault_id = ANY($2::uuid[]) AND h.status <> 'cancelled'
      ORDER BY h.created_at`,
    [companyId, rows.map((r) => r.id)],
  );
  const date = (v: unknown) => (v ? new Date(v as string) : null);
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    driverId: r.driver_id,
    vehicleId: r.vehicle_id,
    vehicleName: r.vehicle_name ?? null,
    plateNumber: r.plate_number ?? null,
    note: r.note,
    lat: r.lat,
    lng: r.lng,
    createdAt: new Date(r.created_at),
    stuckAt: date(r.stuck_at),
    decision: r.decision,
    deskClosedAt: date(r.desk_closed_at),
    driverFreedAt: date(r.driver_freed_at),
    handoffs: handoffs
      .filter((h) => h.fault_id === r.id)
      .map((h) => ({
        id: h.id,
        orderId: h.order_id,
        leg: h.leg,
        toDriverId: h.to_driver_id,
        toDriverName: h.to_name,
        createdAt: new Date(h.created_at),
        startedAt: date(h.started_at),
        status: h.status,
        decidedAt: date(h.decided_at),
      })),
  }));
}
