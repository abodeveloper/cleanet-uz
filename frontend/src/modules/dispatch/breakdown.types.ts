import type { DispatchLeg } from './types';

/** «Mashina buzildi» — server `BreakdownService` bilan bir shakl. */
export type FaultKind = 'stuck' | 'unsafe' | 'minor';
export type FaultDecision = 'stop' | 'return';

export interface CargoOrder {
  orderId: string;
  leg: DispatchLeg;
  orderNumber: number;
  customerName: string;
  /** Buyumlar soni. */
  items: number;
}

export interface RoadLeg {
  km: number;
  minutes: number;
}

export interface MyFault {
  id: string;
  kind: FaultKind;
  decision: FaultDecision | null;
  note: string | null;
  vehicleName: string | null;
  plateNumber: string | null;
  reportedAt: string;
  /** Beradigan odam yo'q edi — mijozlarga yangi vaqt berilgan. */
  deskClosed: boolean;
  /** Korxona telefoni; kiritilmagan bo'lsa tugma chiqmaydi. */
  officePhone: string | null;
  cargo: (CargoOrder & { rescued: boolean })[];
  /** Oldindagi manzillar soni. */
  ahead: number;
  rescuers: {
    driverId: string;
    name: string;
    phone: string | null;
    started: boolean;
    leg: RoadLeg | null;
    orderIds: string[];
  }[];
  taken: { name: string; count: number; at: string | null } | null;
}

export interface IncomingCargo {
  faultId: string;
  fromName: string;
  fromPhone: string | null;
  vehicleName: string | null;
  plateNumber: string | null;
  point: { lat: number; lng: number } | null;
  leg: RoadLeg | null;
  started: boolean;
  orders: (CargoOrder & { scan: boolean })[];
}

export interface MyBreakdown {
  fault: MyFault | null;
  incoming: IncomingCargo[];
}
