/**
 * Xarita belgilari izohi — rejimga qarab. Bitta «hamma narsa» ro‘yxati
 * logistika/haydovchi xaritasida chalkashtirardi (yo‘l A/B, P, tezlik —
 * u yerda yo‘q yoki boshqa ma’noda).
 *
 * Mashina rangi: yashil — yuryapti, kulrang — turibdi, sariq — signal
 * yo‘q, ko‘k — tracker ulanmoqda.
 */
export const MAP_LEGEND_VEHICLE = [
  'moving',
  'parked',
  'attention',
  'connecting',
] as const;
export type MapLegendVehicleKey = (typeof MAP_LEGEND_VEHICLE)[number];

/**
 * Yo‘l chizig‘i TEZLIK bo‘yicha (`route-style.ts`): yashil — oddiy, sariq —
 * sekin, qizil — chegaradan oshgan.
 */
export const MAP_LEGEND_ROUTE = ['route', 'routeSlow', 'routeFast'] as const;
export type MapLegendRouteKey = (typeof MAP_LEGEND_ROUTE)[number];

export const MAP_LEGEND_MARKS = [
  'start',
  'end',
  'stop',
  'stopEngine',
  'event',
  'workshop',
  'zone',
] as const;
export type MapLegendMarkKey = (typeof MAP_LEGEND_MARKS)[number];

export type MapLegendKey =
  | MapLegendVehicleKey
  | MapLegendRouteKey
  | MapLegendMarkKey;

/** Qaysi xarita — izoh shu yerda bor belgilarni ko‘rsatadi. */
export type MapLegendKind = 'fleet' | 'logistics' | 'driver';

export type MapLegendSections = {
  vehicles: boolean;
  /** Tezlik bo‘yicha yo‘l + A/B (kun tarixi). */
  route: boolean;
  /** To‘xtash / hodisa — faqat park batafsilida. */
  tripMarks: boolean;
  workshop: boolean;
  zone: boolean;
  /** Telefon joyi (tracker yo‘q haydovchi). */
  person: boolean;
  /** `ops` — tayinlangan/navbat; `driver` — olish/berish; yo‘q — buyurtma yo‘q. */
  orders: 'ops' | 'driver' | null;
};

/** Rejim → qaysi bo‘limlar. */
export function mapLegendSections(kind: MapLegendKind): MapLegendSections {
  if (kind === 'driver') {
    return {
      vehicles: true,
      route: false,
      tripMarks: false,
      workshop: true,
      zone: false,
      person: false,
      orders: 'driver',
    };
  }
  if (kind === 'logistics') {
    return {
      vehicles: true,
      // Mashina tanlansa kun yo‘li chiqadi — A/B va tezlik shu yerda.
      route: true,
      tripMarks: false,
      workshop: true,
      zone: true,
      person: true,
      orders: 'ops',
    };
  }
  return {
    vehicles: true,
    route: true,
    tripMarks: true,
    workshop: true,
    zone: true,
    person: false,
    orders: null,
  };
}

/** `dispatch` bor-yo‘qligidan odatiy rejim. */
export function resolveMapLegendKind(
  hasDispatch: boolean,
  orderLegend?: 'ops' | 'driver' | null,
): MapLegendKind {
  if (!hasDispatch) return 'fleet';
  if (orderLegend === 'driver') return 'driver';
  return 'logistics';
}
