import { extractOrderRef } from '../tools/assistant-message.util';
import { parseAnyScript } from './action-text.util';
import { toYou } from './explicit-actions';

/**
 * «Mijozga ayt, 10 daqiqada boraman», «№ 6 mijoziga yoz: tushdan keyin
 * boramiz», «Kamolaga sms yubor gilami tayyor deb». Modelsiz: matn xodimning
 * o'z so'zi, mijozga model yozgan gap ketmaydi. Sof.
 */
export type CustomerMessageRequest = {
  /** Kimga: ism yoki telefon; bo'sh — «mijozga» deyilgan. */
  who: string;
  orderRef: string | null;
  text: string;
  /** «Mijozga» deb aniq aytilgan (bo'lmasa ism xodimniki bo'lishi ham mumkin). */
  explicit: boolean;
};

const Q = "[‘'`’ʻ]?";
const SAY = `(?:(?:xabar|sms|habar|smska|telegram(?:dan|ga)?)\\s+)?(?:ayt|yoz|yubor|yetkaz|jo${Q}nat)(?:ib)?(?:\\s*(?:qo${Q}y|yubor|ber))?(?:gin|ing(?:lar)?|vor(?:ing)?)?`;
/** «Kamolaga ayt …» / «mijozga yozing: …». */
const FRONT = new RegExp(
  `^(.{0,60}?)(?:ga|ka|qa)[\\s,]+${SAY}(?!\\p{L})\\s*[:,—-]?\\s*(.+)$`,
  'isu',
);
/** «mijozga 10 daqiqada boraman deb ayt». */
const back = (dative: string) =>
  new RegExp(
    `^(.{0,60}?)(?:${dative})[\\s,:]+(.+?)\\s*,?\\s+(?:deb|degin|deya)\\s+${SAY}[.!]?$`,
    'isu',
  );
/**
 * «Malika Rahimovaga … deb yoz»: «-ka» faqat «k» dan, «-qa» faqat «q» dan
 * keyin qo'shimcha — aks holda mijoz «Mali» bo'lib qolardi (2026-12-29).
 * Shevadagi «-ka» — ikkinchi navbatda.
 */
const BACK = back('ga|(?<=k)ka|(?<=q)qa');
const BACK_LOOSE = back('ga|ka|qa');
const CLIENT = /(?:mijoz|klient|zakazchik|xaridor)(?:i|imiz|im)?(?:n?i?ng)?$/i;

/** Uchinchi shaxs mijozga o'qilganda ikkinchi bo'ladi: «gilami» → «gilamingiz». */
const yours = (t: string): string =>
  toYou(t).replace(
    /(?<!\p{L})(gilam|palos|korpa|ko[‘'`’ʻ]rpa|parda|adyol|buyurtma|buyum)(lar)?(s?i)(?=\s)/giu,
    (_all, w: string, many = '') =>
      `${w}${many}${/a$/i.test(w + many) ? 'ngiz' : 'ingiz'}`,
  );

function parse(message: string): CustomerMessageRequest | null {
  const m = message.trim();
  if (/\?\s*$/.test(m)) return null;
  const hit = BACK.exec(m) ?? BACK_LOOSE.exec(m) ?? FRONT.exec(m);
  if (!hit) return null;
  const head = hit[1].trim();
  const text = hit[2]
    .trim()
    .replace(/\s*,?\s+(?:deb|degin|deya)[.!]?$/i, '')
    .replace(/^["«“]+|["»”]+$/g, '')
    .trim();
  // «№ 4 tayyor bo'lsa menga aytib qo'y» — o'ziga, mijozga emas.
  if (
    !head ||
    text.length < 2 ||
    /(?<!\p{L})(men|biz|sen|o[‘'`’ʻ]?zim)$/iu.test(head)
  ) {
    return null;
  }
  // «№ 6 ga izoh yoz», «savatga yoz» — mijozga xabar emas.
  // «№ 5 manziliga … deb yozib qo'y» — buyurtma maydoni, odam emas.
  if (
    /(?<!\p{L})(manzil|adres|telefon|raqam|nomer|ism|vaqt|muddat|narx|summa|sana|savat|qog)\p{L}*$/iu.test(
      head,
    )
  ) {
    return null;
  }
  if (
    /izoh|eslat|kassa|xodim|ishchi|hamma|barcha/i.test(head) ||
    /^izoh/i.test(text)
  ) {
    return null;
  }
  const orderRef = extractOrderRef(head);
  const explicit = CLIENT.test(head);
  const who = head
    .replace(CLIENT, '')
    .replace(
      /(?:№|#|n)?\s*\d{1,6}(?!\d)\s*(?:-?\s*(?:chi|buyurtma\S*|zakaz\S*))?/gi,
      (x) =>
        orderRef && x.replace(/\D/g, '') === orderRef.replace(/\D/g, '')
          ? ' '
          : x,
    )
    .replace(/\s+(?:ning|degan)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!explicit && !who) return null;
  return { who, orderRef, text: yours(text), explicit };
}

/** «Сообщи клиенту, что ковёр готов», «напиши клиенту № 6: …». */
const RU =
  /^(?:пожалуйста,?\s+)?(?:сообщи|скажи|напиши|передай|отправь|предупреди)(?:те)?\s+(?:сообщение\s+)?клиент(?:у|а|ке)(?:\s+(?:по\s+)?(?:заказ[ау]\s+)?(?:№|#)\s*(\d{1,8}))?\s*[:,—-]?\s*(?:что\s+)?(.{2,})$/isu;

/** «Message the customer of № 6: we arrive in 10 minutes». */
const EN =
  /^(?:please\s+)?(?:tell|message|write\s+to|text)\s+(?:the\s+)?(?:customer|client)(?:\s+(?:of|for)\s+(?:the\s+)?(?:order\s+)?(?:№|#)\s*(\d{1,8}))?\s*[:,—-]?\s*(?:that\s+)?(.{2,})$/isu;

export function parseCustomerMessage(
  message: string,
): CustomerMessageRequest | null {
  const ru = message.trim().endsWith('?')
    ? null
    : (RU.exec(message.trim()) ?? EN.exec(message.trim()));
  if (ru) {
    return {
      who: '',
      orderRef: ru[1] ?? null,
      text: ru[2].trim(),
      explicit: true,
    };
  }
  return parseAnyScript(message, parse, (r, back) => ({
    ...r,
    text: back(r.text),
  }));
}

/**
 * Mijozga yozish buyrug'i — modelsiz yo'lga tushsin. Ismli gapda «yoz /
 * yubor / xabar» bo'lishi shart: «Umidga ayt» allaqachon xodim yo'lida.
 */
export function isCustomerMessage(message: string): boolean {
  const r = parseCustomerMessage(message);
  if (!r) return false;
  return (
    r.explicit ||
    r.orderRef !== null ||
    (r.who.split(' ').length <= 4 && /^\p{Lu}|^\+?\d/u.test(r.who))
  );
}
