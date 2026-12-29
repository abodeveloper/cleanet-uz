import { foldText, matchesAny } from './action-text.util';

export const CARD_STATES = ['pending', 'done', 'cancelled', 'failed'] as const;
export type CardState = (typeof CARD_STATES)[number];
export type CardResult = { state: CardState; text?: string; type?: string };

/**
 * «Yaratildimi?», «tasdiqladim», «bajardingmi» — amal NATIJASI so'ralyapti,
 * buyruq emas. Ilgari ochiq karta suhbatining davomi deb olinib, YANA bitta
 * buyurtma kartasi tayyorlanardi (owner, 2026-12-25). Faqat majhul va 2-shaxs:
 * «Umid ishni boshladimi» boshqa savol. «Yopildimi» yo'q — u kassa haqida.
 */
const RESULT_QUESTION = new RegExp(
  [
    '(?<!\\p{L})(?:yarat|och|saqla|yoz|bajar|kirit|qosh|biriktir|rasmiylashtir|(?:qabul|bekor) qil)(?:il)?(?:di|gan|ding|dingiz|ganmi|dizmi)mi(?!\\p{L})',
    '(?<!\\p{L})(?:yarat|saqla|bajar)(?:n|l)?(?:il)?(?:di|gan)mi(?!\\p{L})',
    '(?<!\\p{L})(?:buyurtma|zakaz|karta|chiqim|tolov)\\S*\\s+(?:\\S+\\s+)?(?:tushdi|otdi|boldi|bormi|ketdi)(?:mi)?(?!\\p{L})',
    '(?<!\\p{L})tasdiqla(?:dim|b (?:qoydim|boldim|yubordim))(?:mi)?(?!\\p{L})',
    // «Rostdan bosdimmi?», «bosdim», «qo\'shildimi» (egasi, 2026-12-30).
    '(?<!\\p{L})(?:(?:bajarish(?:ni)?|tugma(?:ni|sini)?|karta(?:ni|sini)?|rostdan(?: ham)?|men|uni)\\s+)?bosdim(?:mi)?(?!\\p{L})',
    '(?<!\\p{L})(?:yubor|otkaz|qoy|ozgar|biriktir|qosh)(?:il)?(?:di|gan)mi(?!\\p{L})',
    '(?:создал(?:ся|и|о)?|создан[ао]?|сохранил(?:ось|ся)|записал(?:ось|ся)|открыл(?:ся|и))(?!\\p{L})(?:.*\\?|.* ли)|(?<!\\p{L})я подтвердил|нажал[а]? (?:кнопку|выполнить)',
    '(?:was|is|did|has).{0,40}(?:created|saved|recorded|opened)|i (?:have )?confirmed',
  ].join('|'),
  'u',
);

export function asksActionResult(message: string): boolean {
  // Uzun xabarda bu so'zlar boshqa gap ichida keladi.
  return (
    foldText(message).split(' ').length <= 10 &&
    // «Nechta buyurtma bo'ldi» — hisobot, natija emas.
    !/(?<![a-z])(necha|nechta|nechtasi|qancha|kim|qaysi|oylar|sutka)|сколько|how many/.test(
      foldText(message),
    ) &&
    matchesAny(RESULT_QUESTION, message)
  );
}

const LABEL: Record<CardState, string> = {
  done: 'BAJARILDI — xodim tasdiqladi, bazaga yozildi',
  cancelled: 'BEKOR QILINDI — hech narsa yozilmadi',
  failed: 'BAJARILMADI — xato chiqdi, hech narsa yozilmadi',
  pending: 'HALI TASDIQLANMAGAN — tugma bosilmagan, hech narsa yozilmagan',
};

/**
 * Karta natijasi suhbat tarixida. Hal bo'lgani matnning BOSHIDA turadi:
 * `askIdOf` savolni matn boshidan taniydi, ya'ni zanjir shu bilan yopiladi va
 * keyingi gap («manzili Chilonzor») ikkinchi buyurtma kartasini ochmaydi.
 * Eski «bosilmaguncha hech narsa yozilmaydi» gapi olib tashlanadi — aks holda
 * model o'shanga ishonadi.
 */
export function withCardResults(
  body: string,
  cards: CardResult[] | undefined,
  isCardPrompt: (text: string) => boolean,
): string {
  if (!cards?.length) return body;
  const lines = cards.map((c) => {
    const text = c.text?.replace(/\s+/g, ' ').trim();
    return `(Tasdiq kartasi: ${LABEL[c.state]}${text ? `. ${text}` : ''})`;
  });
  const open = cards.every(
    (c) => c.state === 'pending' || c.state === 'failed',
  );
  if (open) return `${body}\n${lines.join('\n')}`;
  return isCardPrompt(body) ? lines.join('\n') : `${lines.join('\n')}\n${body}`;
}

/** Tarixdagi shu javobning kartasi hal bo'lgan (bosilgan yoki bekor qilingan). */
export const cardSettled = (text: string): boolean =>
  text.includes(LABEL.done) || text.includes(LABEL.cancelled);
