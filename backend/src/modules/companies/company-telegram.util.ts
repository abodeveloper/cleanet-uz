import type { Company } from '../../entities/company.entity';

/** Korxona o‘z mijoz botini sozlaganmi (token + username). */
export function companyHasCustomerBot(
  company:
    | Pick<Company, 'telegramBotToken' | 'telegramBotUsername'>
    | null
    | undefined,
): boolean {
  return Boolean(
    company?.telegramBotToken?.trim() && company?.telegramBotUsername?.trim(),
  );
}

export function companyBotDeepLink(
  username: string | null | undefined,
): string | null {
  const u = username?.trim().replace(/^@/, '');
  if (!u) return null;
  return `https://t.me/${u}`;
}
