import { withPayName } from '@/modules/payments/utils/pay-name';

/**
 * Korxonaning HOZIRGI onlayn to'lovi haqidagi matnlar. Faqat shular
 * almashtiriladi: obuna, SMS balansi va sozlamadagi «Click» — boshqa hisob,
 * o'tgan hodisalar (jurnal, bildirishnoma) esa o'z tizimi nomi bilan qoladi.
 */
const ONLINE_PAY_TEXT =
  /^(payment\.(clickOnline|collect)\.|toast\.payments\.clickLink|assistant\.actions\.sendPayLink\.|tasks\.driver\.(online|cancelOnline|addClick|advanceChannelClick|advanceClick|paidClickLabel))/;

let provider: string | null = null;

export function setOnlinePayProvider(value: string | null | undefined): void {
  provider = value ?? null;
}

export function onlinePayText(key: string, text: string): string {
  return provider === 'rahmat' && ONLINE_PAY_TEXT.test(key) ? withPayName(text, provider) : text;
}
