import { ConfigService } from '@nestjs/config';
import type { JwtSignOptions } from '@nestjs/jwt';

/** Productionda ishlatilishi taqiqlangan ma'lum (namuna) sirlar. */
const INSECURE_SECRETS = new Set([
  'smartwash-dev-secret',
  'smartwash-dev-secret-change-in-production',
]);

/**
 * JWT sirini xavfsiz o'qiydi. Sir yo'q bo'lsa — ilova ishga tushmaydi
 * (zaxira qiymat yo'q, aks holda hamma bir xil ma'lum sirdan token yasab
 * multi-tenant izolyatsiyasini buzishi mumkin edi). Productionda zaif
 * namuna sir ishlatilsa ham ishga tushirishni to'xtatadi.
 */
export function getJwtSecret(config: ConfigService): string {
  const secret = config.get<string>('JWT_SECRET');

  if (!secret || !secret.trim()) {
    throw new Error(
      "JWT_SECRET aniqlanmagan. Ilovani ishga tushirishdan oldin .env da JWT_SECRET ni o'rnating.",
    );
  }

  const isProduction = config.get<string>('NODE_ENV') === 'production';
  if (isProduction && INSECURE_SECRETS.has(secret.trim())) {
    throw new Error(
      "Productionda namuna JWT_SECRET ishlatib bo'lmaydi. Kuchli tasodifiy sir o'rnating.",
    );
  }

  return secret;
}

/**
 * Access token amal qilish muddati. Env (JWT_EXPIRES_IN) orqali sozlanadi;
 * masalan '15m', '1h', '7d'. Standart '7d' (mavjud xatti-harakat).
 * Qisqaroq muddat xavfsizroq, lekin refresh oqimisiz foydalanuvchi tez-tez
 * qayta kirishiga olib keladi.
 */
export function getJwtExpiresIn(
  config: ConfigService,
): JwtSignOptions['expiresIn'] {
  const value = config.get<string>('JWT_EXPIRES_IN')?.trim() || '7d';
  return value as JwtSignOptions['expiresIn'];
}
