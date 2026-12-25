/**
 * Suhbatdan modelga nima boradi. Ilgari faqat oxirgi 6 xabar borardi: uch
 * savoldan keyin AI boshida aytilgan ism va manzilni bilmay, qayta so'rardi
 * (egasi, 2026-12-25). Endi 24 ta, lekin eskisi QISQA: xodimning gapi — fakt
 * (ism, manzil), AI ning uzun javobidan esa birinchi jumlalar yetadi. Rad
 * etilgan variant — hammasini to'liq yuborish: har savol bir necha barobar
 * qimmatlashardi, foydasi esa oxirgi javoblarda.
 */
export const MODEL_TURNS = 24;
/** Oxirgi shuncha xabar batafsil boradi. */
const FRESH_TURNS = 6;
const FRESH_CHARS = 1000;
const OLD_USER_CHARS = 400;
const OLD_ANSWER_CHARS = 220;

type Role = 'user' | 'assistant';

/** Oxirdan `fromEnd`-o'rindagi (0 — eng oxirgi) xabarga necha belgi. */
export const turnChars = (role: Role, fromEnd: number): number =>
  fromEnd < FRESH_TURNS
    ? FRESH_CHARS
    : role === 'user'
      ? OLD_USER_CHARS
      : OLD_ANSWER_CHARS;

/** Oxirgi `MODEL_TURNS` xabar, har biriga o'z uzunligi bilan. */
export function rememberedTurns<T extends { role: Role }, R>(
  turns: T[],
  cut: (turn: T, max: number) => R,
): R[] {
  const kept = turns.slice(-MODEL_TURNS);
  return kept.map((t, i) => cut(t, turnChars(t.role, kept.length - 1 - i)));
}

export type AssistantPerson = {
  name: string;
  role: string;
  company: string;
  /** «Eslab qol» deganlari (`memory/`). */
  memories: string[];
};

/** Prompt «Kontekst» i: kim bilan gaplashilyapti. */
export function personLines(p: AssistantPerson): string {
  return [
    p.name
      ? `- Siz bilan gaplashayotgan xodim: ${p.name}. «Men kimman?», «ismim nima?» — shu ism va rolini ayting.`
      : '',
    p.company ? `- Korxona: ${p.company}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** Prompt qoidasi: tanish odam bilan gaplashish va xotira haqida rost gap. */
export const PERSON_RULE = `18) Xodimning ismi «Kontekst»da turadi. Ismi bilan murojaat qilsa bo‘ladi (har javobda emas); «aka», «opa» ni o‘zingiz
    qo‘shmang. Suhbatda boshqa ism yoki murojaat so‘ragan bo‘lsa — o‘shani ishlating.
    Suhbat tarixida AYTILGAN narsani (ism, telefon, manzil, buyurtma, davr) qayta so‘ramang — o‘shandan oling.
    Bilmaganingizga «xavfsizlik uchun ko‘rsatilmaydi» kabi sabab to‘qimang. Ismini, rolini va korxonasini HAR suhbatda
    bilasiz (tizimdan). «Doimiy istaklari va faktlari»ni ham.
    Boshqa suhbatda gaplashilgan QOLGAN narsalarni bilmaysiz: «keyingi safar eslayman» deb va’da bermang. Xodim doimiy istak
    yoki fakt aytsa («menga qisqa yoz») — «Eslab qol: …» deb yozsa, hamma suhbatda bilishingizni ayting.
    Doimiy xotiraga O‘ZINGIZ yoza yoki undan o‘chira olmaysiz: «eslab qoldim», «unutdim» DEMANG.`;
