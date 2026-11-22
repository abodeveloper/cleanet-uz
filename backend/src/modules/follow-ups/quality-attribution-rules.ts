/**
 * «Kimning ishiga shikoyat?» — sof qoida (bazasiz).
 *
 * Shikoyat buyumni ko'rsatsa — faqat o'sha buyum ishtirokchilariga, ish
 * jurnalidagi ULUSHIGA qarab (60% → 0,6); buyum ko'rsatilmasa — buyurtmaning
 * hamma buyumlariga. Sabab kimga tegishli ekanini belgilaydi: dog' — yuvgan,
 * kech — haydovchi, narx — hech kim. Bu jazo emas, signal.
 */

export type StaffGroup = 'wash' | 'pack' | 'driver';

/** Ish jurnali rollari va buyurtmadagi haydovchi rollari. */
export type AttributionRole =
  | 'washer'
  | 'on_site_washer'
  | 'packager'
  | 'driver'
  | 'delivery_driver';

export const ROLE_GROUP: Record<AttributionRole, StaffGroup> = {
  washer: 'wash',
  on_site_washer: 'wash',
  packager: 'pack',
  driver: 'driver',
  delivery_driver: 'driver',
};

const ALL_ROLES = Object.keys(ROLE_GROUP) as AttributionRole[];

/** Sabab → kimga tegishli. Noma'lum / «boshqa» — hammaga (rahbar o'zi ko'radi). */
export const REASON_ROLES: Record<string, AttributionRole[]> = {
  stain: ['washer', 'on_site_washer'],
  damaged: ['washer', 'on_site_washer', 'packager'],
  late: ['driver', 'delivery_driver'],
  service: ['delivery_driver', 'on_site_washer'],
  price: [],
  other: ALL_ROLES,
};

export function rolesForReason(reason: string | null | undefined): AttributionRole[] {
  return REASON_ROLES[reason ?? 'other'] ?? ALL_ROLES;
}

export interface WorkRow {
  orderId: string;
  itemId: string;
  role: AttributionRole;
  workerId: string;
  name: string;
  share: number;
}

export interface DriverRow {
  orderId: string;
  role: 'driver' | 'delivery_driver';
  workerId: string;
  name: string;
}

export interface ComplaintRow {
  orderId: string;
  itemIds: string[];
  reason: string | null;
  /** Topshirishda «Hammasi joyida» deb yozgan xodim (keyin shikoyat chiqdi). */
  saidOkBy: string | null;
}

export interface StaffRow {
  id: string;
  name: string;
  group: StaffGroup;
  /** Yuvish/qadoqlash — ishlagan buyum, haydovchi — buyurtma. */
  worked: number;
  /** Ulush bilan (0,6 + 1 = 1,6). */
  complaints: number;
  /** Shikoyat ulushi foizda; kichik namunada `null` (son ko'rsatiladi). */
  rate: number | null;
  topReason: string | null;
  topReasonCount: number;
  /** «Hammasi joyida» deb topshirgan, keyin shikoyat chiqqan. */
  hidden: number;
}

export const STAFF_RATE_MIN_WORKED = 5;

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * @param worked — davrda yakunlangan buyurtmalar ishi (maxraj)
 * @param complaintWork — shikoyat ochilgan buyurtmalar ishi (surat)
 */
export function attributeComplaints(input: {
  worked: WorkRow[];
  workedDrivers: DriverRow[];
  complaints: ComplaintRow[];
  complaintWork: WorkRow[];
  complaintDrivers: DriverRow[];
}): { rows: StaffRow[]; team: Record<StaffGroup, number | null> } {
  type Acc = StaffRow & { units: Set<string>; reasons: Map<string, number> };
  const acc = new Map<string, Acc>();
  const row = (id: string, name: string, group: StaffGroup): Acc => {
    const key = `${group}:${id}`;
    let r = acc.get(key);
    if (!r) {
      r = {
        id,
        name,
        group,
        worked: 0,
        complaints: 0,
        rate: null,
        topReason: null,
        topReasonCount: 0,
        hidden: 0,
        units: new Set(),
        reasons: new Map(),
      };
      acc.set(key, r);
    }
    return r;
  };

  // Shikoyat buyurtmasi davrdan oldin yakunlangan bo'lsa ham maxrajga kiradi —
  // aks holda ulush 100% dan oshardi.
  for (const w of [...input.worked, ...input.complaintWork]) {
    row(w.workerId, w.name, ROLE_GROUP[w.role]).units.add(w.itemId);
  }
  for (const d of [...input.workedDrivers, ...input.complaintDrivers]) {
    row(d.workerId, d.name, 'driver').units.add(d.orderId);
  }

  for (const c of input.complaints) {
    const roles = rolesForReason(c.reason);
    const reasonKey = c.reason ?? 'other';
    const orderWork = input.complaintWork.filter((w) => w.orderId === c.orderId);
    const items =
      c.itemIds.length > 0 ? c.itemIds : [...new Set(orderWork.map((w) => w.itemId))];
    const credit = (r: Acc, amount: number) => {
      r.complaints += amount;
      r.reasons.set(reasonKey, (r.reasons.get(reasonKey) ?? 0) + 1);
    };
    for (const itemId of items) {
      const rows = orderWork.filter((w) => w.itemId === itemId && roles.includes(w.role));
      // Har ROL ichida bitta birlik ulushga qarab bo'linadi.
      const byRole = new Map<AttributionRole, WorkRow[]>();
      for (const w of rows) byRole.set(w.role, [...(byRole.get(w.role) ?? []), w]);
      for (const list of byRole.values()) {
        const total = list.reduce((a, w) => a + w.share, 0) || list.length;
        for (const w of list) {
          credit(row(w.workerId, w.name, ROLE_GROUP[w.role]), (w.share || 1) / total);
        }
      }
    }
    for (const d of input.complaintDrivers) {
      if (d.orderId !== c.orderId || !roles.includes(d.role)) continue;
      credit(row(d.workerId, d.name, 'driver'), 1);
    }
    if (c.saidOkBy) {
      const own = [...acc.values()].filter((r) => r.id === c.saidOkBy);
      const target = own.find((r) => r.group === 'driver') ?? own[0];
      if (target) target.hidden += 1;
    }
  }

  const rows: StaffRow[] = [...acc.values()]
    .map((r) => {
      const worked = r.units.size;
      let topReason: string | null = null;
      let topReasonCount = 0;
      for (const [k, v] of r.reasons) {
        if (v > topReasonCount) {
          topReason = k;
          topReasonCount = v;
        }
      }
      return {
        id: r.id,
        name: r.name,
        group: r.group,
        worked,
        complaints: round1(r.complaints),
        rate:
          worked >= STAFF_RATE_MIN_WORKED
            ? Math.round((r.complaints / worked) * 100)
            : null,
        topReason,
        topReasonCount,
        hidden: r.hidden,
      };
    })
    .filter((r) => r.worked > 0 || r.complaints > 0)
    .sort((a, b) => b.complaints - a.complaints || b.hidden - a.hidden || b.worked - a.worked);

  const team = {} as Record<StaffGroup, number | null>;
  for (const g of ['wash', 'pack', 'driver'] as StaffGroup[]) {
    const list = rows.filter((r) => r.group === g);
    const worked = list.reduce((a, r) => a + r.worked, 0);
    const complaints = list.reduce((a, r) => a + r.complaints, 0);
    team[g] = worked >= STAFF_RATE_MIN_WORKED ? Math.round((complaints / worked) * 100) : null;
  }
  return { rows, team };
}
