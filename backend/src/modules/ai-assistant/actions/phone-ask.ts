import { extractOrderRef } from '../tools/assistant-message.util';
import { extractUzPhone, foldText } from './action-text.util';
import { nameTokens, type NameToken } from './order-action-rules';

/**
 * «Dilnozaning telefonini ber» — raqam SERVERDAN, modelsiz. Modelga telefon
 * berilmaydi (maxfiylik), shuning uchun u faqat oxirgi 4 raqamini aytardi va
 * xodim baribir mijoz kartasini qidirardi (2026-12-25).
 */
export type PhoneAsk = { tokens: NameToken[]; orderRef: string | null };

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
  const tokens = nameTokens(message).filter(
    (n) => !n.variants.some((v) => FILLER.has(v)),
  );
  const ref = extractOrderRef(message);
  const orderRef = ref && /^\d+$/.test(ref) ? ref : null;
  // «Telefon» ning o'zi — savol emas; ism, buyurtma yoki so'rov so'zi bo'lsin.
  // Uch so'zdan ko'p bo'lsa — bu ism emas, boshqa gap.
  if (tokens.length > 3) return null;
  if (!ASK.test(t) && !tokens.length && !orderRef) return null;
  return { tokens, orderRef };
}
