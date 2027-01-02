import { PaymentMethod } from '../enums';

/**
 * Mijoz onlayn to'laydigan tizimlar (`payments.external_provider`).
 *
 * Bu ro'yxat ortiqcha to'lov himoyalarining hammasida turadi («bitta havola»,
 * havolani qoldiqqa moslash, buyurtma yopilganda havolani yopish). Ilgari ularda
 * `'click'` qo'lda yozilgan edi: yangi tizim bittasida esdan chiqsa mijoz naqd
 * ham, onlayn ham to'lab qo'yardi.
 */
export const ONLINE_PAY_PROVIDERS = ['click', 'rahmat'] as const;
export type OnlinePayProvider = (typeof ONLINE_PAY_PROVIDERS)[number];

export const ONLINE_PROVIDER_METHOD: Record<OnlinePayProvider, PaymentMethod> =
  {
    click: PaymentMethod.CLICK,
    rahmat: PaymentMethod.RAHMAT,
  };

/** Mijoz va xodim ko'radigan nom. */
export const ONLINE_PROVIDER_NAME: Record<OnlinePayProvider, string> = {
  click: 'Click',
  rahmat: 'Rahmat',
};

export function isOnlineProvider(
  value: string | null | undefined,
): value is OnlinePayProvider {
  return (ONLINE_PAY_PROVIDERS as readonly string[]).includes(value ?? '');
}
