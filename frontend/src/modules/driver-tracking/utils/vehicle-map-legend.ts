/**
 * Xarita belgilari izohi (web va mobil) — DOIM to'liq ro'yxat. Izoh —
 * ma'lumotnoma: belgilar xaritaga qarab paydo bo'lib-yo'qolsa panel har kuni
 * boshqacha ko'rinar va odam «!» ma'nosini u birinchi chiqqanda emas,
 * oldindan bilmasdi (foydalanuvchi so'ragan). Mashina holatlari BITTA
 * qatorda — panel xaritani yopib qo'ymasin.
 *
 * Mashina rangi: yashil — yuryapti, kulrang — turibdi, sariq — signal
 * uzilgan/yo'q (diqqat), ko'k — tracker ulanmoqda.
 */
export const MAP_LEGEND_VEHICLE = ['moving', 'parked', 'attention', 'connecting'] as const;
export type MapLegendVehicleKey = (typeof MAP_LEGEND_VEHICLE)[number];

/**
 * Yo'l chizig'i TEZLIK bo'yicha (`route-style.ts`): yashil — oddiy, sariq —
 * sekin (tirbandlik), qizil — tezlik chegarasidan oshgan. Ranglar o'sha
 * fayldagi `ROUTE_BAND_COLOR` dan.
 */
export const MAP_LEGEND_ROUTE = ['route', 'routeSlow', 'routeFast'] as const;
export type MapLegendRouteKey = (typeof MAP_LEGEND_ROUTE)[number];

export const MAP_LEGEND_MARKS = ['start', 'end', 'stop', 'stopEngine', 'event', 'workshop', 'zone'] as const;
export type MapLegendMarkKey = (typeof MAP_LEGEND_MARKS)[number];

export type MapLegendKey = MapLegendVehicleKey | MapLegendRouteKey | MapLegendMarkKey;
