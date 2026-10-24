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

export const MAP_LEGEND_MARKS = ['route', 'start', 'end', 'stop', 'stopEngine', 'event', 'workshop', 'zone'] as const;
export type MapLegendMarkKey = (typeof MAP_LEGEND_MARKS)[number];

export type MapLegendKey = MapLegendVehicleKey | MapLegendMarkKey;
