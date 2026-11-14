/**
 * `vehicle_day` matni — mashinaning BITTA kuni: qancha yurdi, kim haydadi,
 * qayerda uzoq turdi (dvigatel yoniqmi), tezlik va boshqa buzilishlar.
 * Manba — mashina sahifasidagi «Kun» bo'limi (`VehicleTrackingService.history`),
 * ya'ni chat va sahifa bir xil raqam aytadi. Sof: ma'lumot tashqaridan.
 */
type VehicleHistory = {
  vehicle: { name: string; plateNumber: string | null };
  date: string;
  distanceKm: number;
  stats: {
    movingMinutes: number;
    idleMinutes: number | null;
    engineMinutes: number | null;
  };
  drivers: Array<{
    driverName: string;
    distanceKm: number;
    from: string;
    to: string | null;
  }>;
  unassignedKm: number;
  trips: Array<{ distanceKm: number; maxSpeedKmh: number }>;
  stops: Array<{
    from: string;
    to: string;
    minutes: number;
    engineOn: boolean | null;
  }>;
  events: Array<{
    kind: string;
    at: string;
    speed: number | null;
    detail: string | null;
  }>;
  speedLimitKmh: number | null;
};

/** Xodim so'raydigan hodisalar; qolganlari (online, hudud) shovqin. */
const EVENT_UZ: Record<string, string> = {
  overspeed: 'tezlik oshdi',
  afterHours: 'ish vaqtidan tashqari harakat',
  powerCut: 'tracker quvvatdan uzildi',
  sos: 'SOS tugmasi',
  offline: 'tracker aloqasi uzildi',
  lowBattery: 'tracker batareyasi past',
};

/** Shundan uzoq to'xtash aytiladi (qisqasi — svetofor, yuk tushirish). */
const LONG_STOP_MINUTES = 20;

const hm = (minutes: number | null) => {
  if (minutes == null) return 'noma’lum (ACC ulanmagan)';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h ? `${h} soat ${m} daqiqa` : `${m} daqiqa`;
};

const km = (v: number) =>
  `${(Math.round(v * 10) / 10).toString().replace('.', ',')} km`;

export function formatVehicleDay(
  h: VehicleHistory,
  stamp: (iso: string) => string,
): string {
  const title = `${h.vehicle.name}${h.vehicle.plateNumber ? ` (${h.vehicle.plateNumber})` : ''}, ${h.date}`;
  if (h.distanceKm < 0.3 && h.trips.length === 0) {
    return `${title}: harakat bo‘lmagan (yo‘l yozilmagan).`;
  }
  const maxSpeed = h.trips.reduce((m, t) => Math.max(m, t.maxSpeedKmh), 0);
  const longStops = h.stops.filter((s) => s.minutes >= LONG_STOP_MINUTES);
  const events = h.events.filter((e) => EVENT_UZ[e.kind]);
  const lines = [
    `${title}:`,
    `- Yurgan: ${km(h.distanceKm)}, ${h.trips.length} ta safar, harakatda ${hm(h.stats.movingMinutes)}`,
    `- Dvigatel yoniq turgan (joyida): ${hm(h.stats.idleMinutes)}`,
    maxSpeed
      ? `- Eng yuqori tezlik: ${Math.round(maxSpeed)} km/soat${h.speedLimitKmh ? ` (chegara ${h.speedLimitKmh})` : ''}`
      : '',
    h.drivers.length
      ? `- Kim haydadi: ${h.drivers
          .map(
            (d) =>
              `${d.driverName || 'noma’lum'} ${km(d.distanceKm)} (${stamp(d.from)}–${d.to ? stamp(d.to) : 'hozir'})`,
          )
          .join('; ')}`
      : '- Kim haydadi: haydovchi belgilanmagan',
    h.unassignedKm >= 0.5
      ? `- Haydovchisiz yurilgan: ${km(h.unassignedKm)} (tizimda haydovchi belgilanmagan payt)`
      : '',
    longStops.length
      ? `- ${LONG_STOP_MINUTES} daqiqadan uzoq to‘xtashlar: ${longStops
          .slice(0, 8)
          .map(
            (s) =>
              `${stamp(s.from)} — ${hm(s.minutes)}${s.engineOn ? ', dvigatel yoniq' : ''}`,
          )
          .join('; ')}`
      : '',
    events.length
      ? `- Hodisalar: ${events
          .slice(0, 8)
          .map(
            (e) =>
              // Hodisa tezligi m/s da (tracker) — km/soatga.
              `${stamp(e.at)} ${EVENT_UZ[e.kind]}${e.kind === 'overspeed' && e.speed ? ` ${Math.round(e.speed * 3.6)} km/soat` : ''}`,
          )
          .join('; ')}`
      : '- Buzilish yo‘q',
  ];
  return lines.filter(Boolean).join('\n');
}
