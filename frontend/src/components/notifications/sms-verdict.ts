import type { CustomerSmsOverview } from '@/modules/notifications';
import type { SmsBalanceOverview } from '@/modules/sms-balance';

export type SmsVerdictKey =
  | 'blockedPlatform'
  | 'blockedNotAllowed'
  | 'off'
  | 'notReady'
  | 'empty'
  | 'low'
  | 'fromBalance'
  | 'atCost'
  | 'quota'
  | 'unlimited';

export type SmsVerdictTone = 'ok' | 'warn' | 'danger' | 'muted';

const TONE: Record<SmsVerdictKey, SmsVerdictTone> = {
  blockedPlatform: 'muted',
  blockedNotAllowed: 'muted',
  off: 'muted',
  notReady: 'warn',
  empty: 'danger',
  low: 'warn',
  fromBalance: 'ok',
  atCost: 'ok',
  quota: 'ok',
  unlimited: 'ok',
};

/** Balans necha SMS'ga yetadi (taxminan, butun). */
export function smsCount(balance: number, price: number | undefined): number {
  return price && price > 0 ? Math.max(0, Math.floor(balance / price)) : 0;
}

/**
 * Sahifa xulosasi — HOZIRGI holat, oy tarixi emas (2026-12-23). Ilgari shu oy
 * bitta SMS balans yetmay ketmagan bo'lsa, rahbar to'ldirgandan keyin ham oy
 * oxirigacha «SMS'lar ketmayapti, balans tugagan» deb turardi; balansda bitta
 * SMS'ga ham yetmaydigan pul qolsa esa «balansdan ketyapti» derdi.
 */
export function smsVerdict(
  data: Pick<CustomerSmsOverview, 'off' | 'platformReady' | 'billing' | 'limit' | 'used' | 'noBalance'>,
  balance: Pick<SmsBalanceOverview, 'balance' | 'serviceSmsPrice' | 'lowThreshold'>,
  on: boolean,
): { key: SmsVerdictKey; tone: SmsVerdictTone; missed: number } {
  const atCost = data.billing === 'at_cost';
  const paidFromBalance = atCost || (data.limit > 0 && data.used >= data.limit);
  let key: SmsVerdictKey;
  if (data.off === 'platform') key = 'blockedPlatform';
  else if (data.off === 'not_allowed') key = 'blockedNotAllowed';
  else if (!on) key = 'off';
  else if (!data.platformReady) key = 'notReady';
  else if (paidFromBalance && balance.balance < (balance.serviceSmsPrice || 1)) key = 'empty';
  else if (paidFromBalance && balance.balance < (balance.lowThreshold ?? 0)) key = 'low';
  else if (atCost) key = 'atCost';
  else if (paidFromBalance) key = 'fromBalance';
  else key = data.limit > 0 ? 'quota' : 'unlimited';
  return { key, tone: TONE[key], missed: key === 'empty' ? 0 : (data.noBalance ?? 0) };
}
