// Biznes vaqt mintaqasi — O'zbekiston (Asia/Tashkent, UTC+5, DST yo'q).
// Barcha bildirishnoma matnlaridagi sana/vaqt shu yerdan formatlanadi (bir xillik uchun).
const BUSINESS_OFFSET_MS = 5 * 60 * 60 * 1000;

// `date` tegishli biznes kunining boshini (Tashkent 00:00) UTC vaqtida qaytaradi.
// Kun chegaralarini (bugun/kechikkan/kelgusi) biznes mintaqasida to'g'ri hisoblash uchun.
export function businessDayStartUtc(date: Date): Date {
  const bd = new Date(date.getTime() + BUSINESS_OFFSET_MS);
  const startWallMs = Date.UTC(
    bd.getUTCFullYear(),
    bd.getUTCMonth(),
    bd.getUTCDate(),
    0,
    0,
    0,
    0,
  );
  return new Date(startWallMs - BUSINESS_OFFSET_MS);
}

// `date` tegishli biznes OYINING boshini (Tashkent 1-kun 00:00) UTC'da qaytaradi.
// Jarayon UTC'da ishlaydi (`timezone.setup.ts`), shuning uchun `new Date(y, m, 1)`
// oy chegarasini 5 soatga siljitardi: 1-sentabr 03:00 (Tashkent) hali AVGUST
// deb sanalardi. Oylik sanoq (qayta yuvish kvotasi) shu chegaraga tayanadi.
export function businessMonthStartUtc(date: Date): Date {
  const bd = new Date(date.getTime() + BUSINESS_OFFSET_MS);
  const startWallMs = Date.UTC(bd.getUTCFullYear(), bd.getUTCMonth(), 1, 0, 0, 0, 0);
  return new Date(startWallMs - BUSINESS_OFFSET_MS);
}

// Biznes kunining oxiri (Tashkent 23:59:59.999) UTC vaqtida.
// Obuna muddati shu nuqtaga qo'yiladi — «bugun tugaydi» degan kun to'liq ishlaydi.
export function businessDayEndUtc(date: Date): Date {
  return new Date(businessDayStartUtc(date).getTime() + 24 * 60 * 60 * 1000 - 1);
}

// Ikki sana orasidagi kalendar kun farqi (biznes mintaqasida): bugun→bugun 0,
// bugun→ertaga 1, bugun→kecha -1. Soat-daqiqa emas, aynan KUN sanaladi —
// obuna muddati va «necha kun qoldi» hisobi shu birlikda ishlaydi.
export function businessDayDiff(from: Date, to: Date): number {
  const fromStart = businessDayStartUtc(from).getTime();
  const toStart = businessDayStartUtc(to).getTime();
  return Math.round((toStart - fromStart) / (24 * 60 * 60 * 1000));
}

// `base` biznes kunining ertasiga, belgilangan soatga (biznes vaqti) mos UTC vaqtni qaytaradi.
// Masalan: 13-iyul kuni yetkazilgan buyurtma → 14-iyul 10:00 (Tashkent) uchun UTC Date.
// Bir kunda (biznes) yetkazilgan barcha buyurtmalar bir xil natijaga keladi (deterministik dedup).
export function nextDayAtBusinessHour(base: Date, hour: number): Date {
  const bd = new Date(base.getTime() + BUSINESS_OFFSET_MS);
  const businessWallMs = Date.UTC(
    bd.getUTCFullYear(),
    bd.getUTCMonth(),
    bd.getUTCDate() + 1,
    hour,
    0,
    0,
    0,
  );
  return new Date(businessWallMs - BUSINESS_OFFSET_MS);
}

// `base` biznes kunidan `days` kun keyingi kunning belgilangan soati (biznes
// vaqti) — UTC Date. `days = 0` → o'sha kunning o'zi.
// Va'da muddati shu yerdan chiqadi: «3 kundan keyin 18:00 gacha».
export function businessDayAtHour(
  base: Date,
  days: number,
  hour: number,
): Date {
  const bd = new Date(base.getTime() + BUSINESS_OFFSET_MS);
  const wallMs = Date.UTC(
    bd.getUTCFullYear(),
    bd.getUTCMonth(),
    bd.getUTCDate() + days,
    hour,
    0,
    0,
    0,
  );
  return new Date(wallMs - BUSINESS_OFFSET_MS);
}

const UZ_MONTHS = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
];

function toBusiness(date: Date): Date {
  return new Date(date.getTime() + BUSINESS_OFFSET_MS);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

// Faqat soat: "21:00".
export function businessTime(date: Date): string {
  const bd = toBusiness(date);
  return `${pad(bd.getUTCHours())}:${pad(bd.getUTCMinutes())}`;
}

// "YYYY-MM-DD" (biznes mintaqasida) — kunlarni solishtirish uchun.
export function businessDateKey(date: Date): string {
  const bd = toBusiness(date);
  return `${bd.getUTCFullYear()}-${pad(bd.getUTCMonth() + 1)}-${pad(bd.getUTCDate())}`;
}

// Biznes mintaqasidagi soat (0–23).
export function businessHour(date: Date): number {
  return toBusiness(date).getUTCHours();
}

// Faqat sana, yil bilan: "12-iyul 2026". Obuna muddati kabi uzoq sanalar uchun —
// soatning ma'nosi yo'q, yil esa kerak (kelasi yilgi sana bilan chalkashmasin).
export function businessDateLabel(date: Date): string {
  const bd = toBusiness(date);
  return `${bd.getUTCDate()}-${UZ_MONTHS[bd.getUTCMonth()]} ${bd.getUTCFullYear()}`;
}

// Odam o'qiydigan sana+soat: bugun/ertaga bo'lsa so'z bilan, aks holda sana bilan.
// Masalan: "Bugun 21:00", "Ertaga 09:30", "12-iyul 21:00".
export function businessDateTimeLabel(
  date: Date,
  now: Date = new Date(),
): string {
  const time = businessTime(date);
  const target = businessDateKey(date);
  const today = businessDateKey(now);
  const tomorrow = businessDateKey(
    new Date(now.getTime() + 24 * 60 * 60 * 1000),
  );

  if (target === today) return `Bugun ${time}`;
  if (target === tomorrow) return `Ertaga ${time}`;

  const bd = toBusiness(date);
  return `${bd.getUTCDate()}-${UZ_MONTHS[bd.getUTCMonth()]} ${time}`;
}

// Biznes kuni kaliti (`YYYY-MM-DD`, Toshkent) — sana ustunlari bilan solishtirish uchun.
export function businessDayKeyOf(date: Date): string {
  return new Date(date.getTime() + BUSINESS_OFFSET_MS).toISOString().slice(0, 10);
}

/** Sifat qo'ng'irog'i shu soatdan (Toshkent) kechroq tushsa — ertasi kunga. */
export const QUALITY_CALL_LATEST_HOUR = 20;

/**
 * Sifat qo'ng'irog'i vaqti: yetkazilgandan `delayHours` keyin, ish vaqtida.
 * `callHour` dan oldin tushsa — o'sha kunning `callHour` iga, kechqurun
 * (`QUALITY_CALL_LATEST_HOUR` dan keyin) — ertasi kunning `callHour` iga.
 */
export function qualityCallTime(delivered: Date, delayHours: number, callHour: number): Date {
  const t = new Date(delivered.getTime() + delayHours * 3_600_000);
  const hour = new Date(t.getTime() + BUSINESS_OFFSET_MS).getUTCHours();
  if (hour < callHour) return businessDayAtHour(t, 0, callHour);
  if (hour >= Math.max(QUALITY_CALL_LATEST_HOUR, callHour + 1)) {
    return businessDayAtHour(t, 1, callHour);
  }
  return t;
}
