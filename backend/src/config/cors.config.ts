/**
 * CORS origin qarorini bitta joyda jamlaydi (main.ts va testlar shundan
 * foydalanadi). Development'da lokal/LAN originlari avtomatik ruxsat etiladi;
 * production'da faqat aniq ro'yxatdagi (CORS_ORIGINS yoki FRONTEND_URL)
 * originlar o'tadi.
 */
const DEV_ORIGIN_PATTERN =
  /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/;

export interface CorsPolicy {
  isProduction: boolean;
  allowedOrigins: string[];
}

/** Env'dan CORS siyosatini o'qiydi. */
export function resolveCorsPolicy(
  env: NodeJS.ProcessEnv = process.env,
): CorsPolicy {
  const allowedOrigins = (env.CORS_ORIGINS ?? env.FRONTEND_URL ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return {
    isProduction: env.NODE_ENV === 'production',
    allowedOrigins,
  };
}

/**
 * Berilgan origin ruxsat etilganmi. `undefined` origin (same-origin,
 * server-server, curl) har doim ruxsat etiladi.
 */
export function isOriginAllowed(
  origin: string | undefined,
  policy: CorsPolicy,
): boolean {
  if (!origin) return true;
  if (!policy.isProduction && DEV_ORIGIN_PATTERN.test(origin)) return true;
  return policy.allowedOrigins.includes(origin);
}
