import { extractOrderRef } from '../tools/assistant-message.util';
import { extractUzPhone, foldText } from './action-text.util';
import { nameTokens, type NameToken } from './order-action-rules';

/**
 * «Dilnozaning telefonini ber» — raqam SERVERDAN, modelsiz. Modelga telefon
 * berilmaydi (maxfiylik), shuning uchun u faqat oxirgi 4 raqamini aytardi va
 * xodim baribir mijoz kartasini qidirardi (2026-12-25).
 */
export type PhoneAsk = {
  tokens: NameToken[];
  orderRef: string | null;
  /** «Manzili qayerda» — telefon o'rniga manzil. */
  address?: boolean;
};

const PHONE_WORD =
  /(?<![a-zа-я])(telefon|tel|nomer|raqam|номер|телефон|phone)(i|ini|ning|ingni|lari|larini|и|а|у)?(?![a-zа-я])/;
const ASK =
  /(?<![a-zа-я])(ber|ayt|kerak|qancha|qanday|nechi|necha|nima|korsat|top|yoz|tashla|bormi|дай|скажи|какой|нужен|покажи|give|show|what)(?![a-zа-я])/;
const OTHER =
  /ozgart|xato|notogri|qosh|almashtir|kirit|sms|yubor|jonat|(buyurtma|zakaz|mashina|karta|hisob|заказ\S*|order)\S*\s+(raqam|nomer|номер)|yangi mijoz|izoh|qongiroq/;
const FILLER = new Set(
  'ber bering ayt ayting kerak qancha qanday nechi necha nima korsat top yoz tashla bormi menga uning unga shu osha mijoz mijozning mijozining xodim haydovchi iltimos qilaman qil qani'.split(
    ' ',
  ),
);

const asked = (message: string): NameToken[] =>
  nameTokens(message).filter((n) => !n.variants.some((v) => FILLER.has(v)));

const ADDRESS_WORD =
  /(?<![a-zа-я])(manzil|adres|lokatsiya|адрес|address)(i|ini|ning|ingni|lari|larini|а|у)?(?![a-zа-я])|(?<![a-z])(uyi|turar joyi)\s+qayer/;
const ADDRESS_ASK =
  /qa(y)?er|qaysi|korsat|ber|ayt|kerak|gde|где|какой|дай|where|what/;
const ADDRESS_OTHER =
  /ozgart|xato|notogri|qosh|almashtir|kirit|yubor|jonat|korxona|filial|tsex|sex|ofis|izoh|yangi mijoz/;

/** «№ 10 mijozining manzili qayerda» — bazadan, modelsiz (manzil ham maxfiy). */
export function parseAddressAsk(message: string): PhoneAsk | null {
  const t = foldText(message);
  if (
    t.split(' ').length > 9 ||
    !ADDRESS_WORD.test(t) ||
    ADDRESS_OTHER.test(t) ||
    !ADDRESS_ASK.test(t)
  ) {
    return null;
  }
  const tokens = asked(message).filter(
    (n) =>
      !n.variants.some((v) =>
        /^(manzil|adres|lokats|адрес|qayer|qaer|qaysi|uy|turar|joy|gde|где|какой)/.test(
          v,
        ),
      ),
  );
  if (tokens.length > 3) return null;
  const ref = extractOrderRef(message);
  return {
    tokens,
    orderRef: ref && /^\d+$/.test(ref) ? ref : null,
    address: true,
  };
}

export function parsePhoneAsk(message: string): PhoneAsk | null {
  const t = foldText(message);
  if (
    t.split(' ').length > 9 ||
    !PHONE_WORD.test(t) ||
    OTHER.test(t) ||
    extractUzPhone(message)
  ) {
    return null;
  }
  const tokens = asked(message);
  const ref = extractOrderRef(message);
  const orderRef = ref && /^\d+$/.test(ref) ? ref : null;
  // «Telefon» ning o'zi — savol emas; ism, buyurtma yoki so'rov so'zi bo'lsin.
  // Uch so'zdan ko'p bo'lsa — bu ism emas, boshqa gap.
  if (tokens.length > 3) return null;
  if (!ASK.test(t) && !tokens.length && !orderRef) return null;
  return { tokens, orderRef };
}
