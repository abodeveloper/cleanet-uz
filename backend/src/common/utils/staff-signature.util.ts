import type { EntityManager } from 'typeorm';
import { In } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { UserRole } from '../enums';
import { sanitizeCustomerBotSettings } from '../settings/customer-bot';
import { toCyrillic } from './uz-cyrillic.util';

/** Yozishmadagi javob muallifi — ekranda ism va rasm. */
export type ChatAuthor = {
  id: string;
  fullName: string;
  avatarUrl: string | null;
};

/** Xabarlarni yozgan xodimlar (bitta so'rov bilan). */
export async function chatAuthors(
  manager: EntityManager,
  ids: (string | null)[],
): Promise<Map<string, ChatAuthor>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  if (!unique.length) return new Map();
  const users = await manager.getRepository(User).find({
    where: { id: In(unique) },
    select: ['id', 'fullName', 'avatarUrl'],
  });
  return new Map(
    users.map((u) => [
      u.id,
      { id: u.id, fullName: u.fullName, avatarUrl: u.avatarUrl ?? null },
    ]),
  );
}

/**
 * Mijozga boradigan javob tepasidagi imzo: «Dilnoza Yusupova, operator:»
 * (egasi, 2026-12-25: AI suhbatni topshirgach kim yozayotgani bilinmasdi).
 * Lavozim faqat operatorda aytiladi: rahbar yoki menejer yozsa ismi yetadi.
 */
export function staffSignature(
  staff: { fullName: string; role: string } | null | undefined,
  lang: 'uz-latn' | 'uz-cyrl' | 'ru',
): string | null {
  const name = staff?.fullName?.trim();
  if (!name) return null;
  if (staff!.role !== UserRole.OPERATOR) {
    return `${lang === 'uz-cyrl' ? toCyrillic(name) : name}:`;
  }
  if (lang === 'ru') return `${name}, оператор:`;
  const text = `${name}, operator:`;
  return lang === 'uz-cyrl' ? toCyrillic(text) : text;
}

/**
 * Shu xodimning imzosi yoki `null` (korxona o'chirgan, ismi yo'q). Bot va
 * Instagram javobi bitta yo'ldan: matn ham, sozlama ham bir xil.
 */
export async function replySignature(
  manager: EntityManager,
  input: {
    companyId: string;
    userId: string;
    lang: 'uz-latn' | 'uz-cyrl' | 'ru';
  },
): Promise<string | null> {
  const company = await manager.getRepository(Company).findOne({
    where: { id: input.companyId },
    select: ['id', 'customerBotSettings'],
  });
  if (!sanitizeCustomerBotSettings(company?.customerBotSettings).staffName) {
    return null;
  }
  const user = await manager.getRepository(User).findOne({
    where: { id: input.userId },
    select: ['id', 'fullName', 'role'],
  });
  return staffSignature(user, input.lang);
}
