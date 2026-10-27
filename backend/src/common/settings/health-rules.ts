/**
 * Biznes tahlili chegaralari — korxona sozlamasi (`companies.health_rules`,
 * JSONB). Defaultlar — bugungi qotirilgan raqamlar («defaultlar bugungi
 * xatti-harakat»): sozlanmagan korxonada hech narsa o'zgarmaydi.
 *
 * Faqat rahbar TUSHUNADIGAN, biznesga qarab farq qiladigan foizlar
 * ochiq: kechikish, qayta yuvish, bekor qilish, savdo va tushum
 * pasayishi, eski qarz ulushi. Qolgan raqamlar (minimal namuna, soat
 * chegaralari) kodda qoladi — ular tahlilning ishonchliligi haqida,
 * biznes qarori emas. Har birida ikki daraja: `warn` — e'tibor,
 * `crit` — jiddiy. `crit` `warn` dan kichik bo'lolmaydi.
 */
export type ThresholdPair = { warn: number; crit: number };

export type HealthRules = {
  /** Va'da muddatidan kech topshirilgan buyurtmalar %. */
  latePct: ThresholdPair;
  /** Qayta yuvishga qaytgan buyumlar %. */
  rewashPct: ThresholdPair;
  /** Bekor qilingan buyurtmalar %. */
  cancelPct: ThresholdPair;
  /** Yangi buyurtmalar o'tgan davrga nisbatan necha % kamaydi. */
  salesDropPct: ThresholdPair;
  /** Tushum necha % kamaydi. */
  revenueDropPct: ThresholdPair;
  /** Mijozlar qarzining 30 kundan eski ulushi %. */
  oldDebtPct: ThresholdPair;
  /** Ish haqining tushumdagi ulushi odatdagidan necha PUNKT oshdi. */
  laborShareRisePp: ThresholdPair;
  /** Chiqimlar (ish haqisiz) necha % oshdi — tushumdan tez bo'lsa. */
  expenseGrowthPct: ThresholdPair;
  /** Sof natija (tushum − ish haqi − chiqim) necha % kamaydi. */
  netResultDropPct: ThresholdPair;
  /** Haydovchi kelishilgan tashriflarning necha %ida kechikdi. */
  driverLatePct: ThresholdPair;
};

export const HEALTH_RULE_KEYS = [
  'latePct',
  'rewashPct',
  'cancelPct',
  'salesDropPct',
  'revenueDropPct',
  'oldDebtPct',
  'laborShareRisePp',
  'expenseGrowthPct',
  'netResultDropPct',
  'driverLatePct',
] as const satisfies ReadonlyArray<keyof HealthRules>;

export const DEFAULT_HEALTH_RULES: HealthRules = {
  latePct: { warn: 15, crit: 30 },
  rewashPct: { warn: 5, crit: 10 },
  cancelPct: { warn: 10, crit: 20 },
  salesDropPct: { warn: 15, crit: 30 },
  revenueDropPct: { warn: 15, crit: 30 },
  oldDebtPct: { warn: 30, crit: 50 },
  laborShareRisePp: { warn: 5, crit: 10 },
  expenseGrowthPct: { warn: 30, crit: 60 },
  netResultDropPct: { warn: 20, crit: 40 },
  driverLatePct: { warn: 30, crit: 50 },
};

export const HEALTH_RULE_MIN = 1;
export const HEALTH_RULE_MAX = 100;

function clampPct(value: unknown, fallback: number): number {
  if (value == null || value === '') return fallback;
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(HEALTH_RULE_MAX, Math.max(HEALTH_RULE_MIN, n));
}

/** Saqlangan (yoki mijoz yuborgan) qiymat → to'liq qoidalar; noto'g'ri qism — default. */
export function resolveHealthRules(raw: unknown): HealthRules {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  const out = {} as HealthRules;
  for (const key of HEALTH_RULE_KEYS) {
    const def = DEFAULT_HEALTH_RULES[key];
    const pair = (r[key] && typeof r[key] === 'object' ? r[key] : {}) as Record<
      string,
      unknown
    >;
    const warn = clampPct(pair.warn, def.warn);
    const crit = Math.max(warn, clampPct(pair.crit, def.crit));
    out[key] = { warn, crit };
  }
  return out;
}
