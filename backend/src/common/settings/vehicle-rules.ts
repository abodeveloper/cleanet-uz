/**
 * Mashinalar qoidalari — korxona sozlamasi (`companies.vehicle_rules`, JSONB).
 *
 * Hammasi standart holatda O'CHIQ («defaultlar bugungi xatti-harakat»):
 * - `afterHours` — mashina ish vaqtidan tashqari yursa xabar. Ish vaqti
 *   ATAYLAB davomatnikidan alohida: haydovchi xodimdan ertaroq chiqadi,
 *   davomat yoqilmagan korxonada esa umuman yo'q bo'lardi;
 * - `speedLimit` — tezlik chegarasi (km/soat), oshsa xabar;
 * - `returnToBase` — shu soatda «Baza» hududidan tashqarida qolgan
 *   mashinalar ro'yxati kuniga BIR marta (o'g'irlik, mashinani shaxsiy
 *   ishga olib ketish belgisi). Baza hududi bo'lmasa hukm yo'q.
 * Sof funksiyalar — bazasiz, test qilinadi.
 */
export interface VehicleRules {
  afterHours: { enabled: boolean; from: string; to: string };
  speedLimit: { enabled: boolean; kmh: number };
  returnToBase: { enabled: boolean; time: string };
}

/** Bazada saqlanadigan shakl — har kalit ixtiyoriy (yo'q = default). */
export type StoredVehicleRules = {
  afterHours?: Partial<VehicleRules['afterHours']>;
  speedLimit?: Partial<VehicleRules['speedLimit']>;
  returnToBase?: Partial<VehicleRules['returnToBase']>;
};

export const DEFAULT_VEHICLE_RULES: VehicleRules = {
  afterHours: { enabled: false, from: '07:00', to: '21:00' },
  speedLimit: { enabled: false, kmh: 80 },
  returnToBase: { enabled: false, time: '21:00' },
};

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Saqlangan (yoki mijoz yuborgan) qiymatni tozalaydi; noto'g'ri qism — default. */
export function resolveVehicleRules(raw: unknown): VehicleRules {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const ah = r.afterHours ?? {};
  const sl = r.speedLimit ?? {};
  const rb = r.returnToBase ?? {};
  const kmh = Math.round(Number(sl.kmh));
  return {
    afterHours: {
      enabled: ah.enabled === true,
      from: typeof ah.from === 'string' && HHMM.test(ah.from) ? ah.from : DEFAULT_VEHICLE_RULES.afterHours.from,
      to: typeof ah.to === 'string' && HHMM.test(ah.to) ? ah.to : DEFAULT_VEHICLE_RULES.afterHours.to,
    },
    speedLimit: {
      enabled: sl.enabled === true,
      kmh: Number.isFinite(kmh) && kmh >= 20 && kmh <= 200 ? kmh : DEFAULT_VEHICLE_RULES.speedLimit.kmh,
    },
    returnToBase: {
      enabled: rb.enabled === true,
      time: typeof rb.time === 'string' && HHMM.test(rb.time) ? rb.time : DEFAULT_VEHICLE_RULES.returnToBase.time,
    },
  };
}

const minuteOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/**
 * Toshkent vaqtidagi daqiqa ish vaqti ICHIDAmi. Tungi oraliq ham
 * (`20:00`–`06:00`) — chegara yarim tundan o'tadi.
 */
export function isWithinVehicleHours(minuteOfDay: number, from: string, to: string): boolean {
  const a = minuteOf(from);
  const b = minuteOf(to);
  if (a === b) return true;
  return a < b ? minuteOfDay >= a && minuteOfDay < b : minuteOfDay >= a || minuteOfDay < b;
}

/** UTC vaqtdan Toshkent kun-daqiqasi (Toshkentda yozgi vaqt yo'q, +5). */
export function tashkentMinuteOfDay(at: Date): number {
  const d = new Date(at.getTime() + 5 * 3600_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

/** Shundan sekin — to'xtab turibdi (GPS tebranishi 2–3 km/soat beradi). */
export const VEHICLE_MOVING_KMH = 5;
/** Tezlik oshishi xabari bitta mashinaga shuncha vaqtda ko'pi bilan bir marta. */
export const OVERSPEED_NOTIFY_WINDOW_MS = 15 * 60_000;
/**
 * Shundan eski nuqta xabar bermaydi — tracker internetsiz to'plab, keyin
 * yuborgan nuqtalar hodisa sifatida yoziladi, lekin soatlab kechikkan
 * «hozir tez yuryapti» xabari yolg'on bo'lardi.
 */
export const VEHICLE_ALERT_MAX_AGE_MS = 10 * 60_000;

export interface VehicleFixAlerts {
  /** Chegaradan oshgan tezlik (km/soat), aks holda `null`. */
  overspeedKmh: number | null;
  afterHours: boolean;
}

/**
 * Bitta nuqta bo'yicha hukm: tezlik chegarasidan oshdimi, ish vaqtidan
 * tashqari yuryaptimi. O'chiq qoida hech qachon hukm bermaydi.
 */
export function judgeVehicleFix(
  rules: VehicleRules,
  fix: { speed: number | null; recordedAt: Date },
): VehicleFixAlerts {
  const kmh = fix.speed == null ? 0 : Math.round(fix.speed * 3.6);
  return {
    overspeedKmh: rules.speedLimit.enabled && kmh > rules.speedLimit.kmh ? kmh : null,
    afterHours:
      rules.afterHours.enabled &&
      kmh >= VEHICLE_MOVING_KMH &&
      !isWithinVehicleHours(tashkentMinuteOfDay(fix.recordedAt), rules.afterHours.from, rules.afterHours.to),
  };
}
