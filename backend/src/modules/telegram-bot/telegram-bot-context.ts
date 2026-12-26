import { AsyncLocalStorage } from 'async_hooks';

/** Platforma boti yoki korxona mijoz boti konteksti (webhook so‘rovi davomida). */
export type TelegramBotRuntime = {
  /** Session kaliti: `platform` yoki `company:{uuid}` */
  botKey: string;
  /** Korxona boti bo‘lsa — company id; platformada null */
  companyId: string | null;
  token: string;
  botUsername: string | null;
  /** platform = faqat xodimlar; company = faqat shu korxona mijozlari */
  kind: 'platform' | 'company';
  /** Tarifda Kabinet bor; `false` — bot eski menyu bilan (`kabinet-links.ts`). */
  kabinet?: boolean;
};

export const telegramBotAls = new AsyncLocalStorage<TelegramBotRuntime>();

export function getTelegramBotRuntime(): TelegramBotRuntime | undefined {
  return telegramBotAls.getStore();
}

export function isCompanyBotRuntime(): boolean {
  return getTelegramBotRuntime()?.kind === 'company';
}

export function companyBotKey(companyId: string): string {
  return `company:${companyId}`;
}

export function platformBotKey(): string {
  return 'platform';
}
