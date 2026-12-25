import { foldText } from '../actions/action-text.util';

/**
 * Doimiy xotira buyruqlari — MODELSIZ (2026-12-25): saqlash, ko'rish va
 * o'chirish tekin va aniq. Model o'zi hech narsa saqlamaydi: xodim aytmagan
 * gap yozilib, keyin har javobni buzib turmasin. Sof.
 */
export const MEMORY_MAX = 20;
export const MEMORY_CHARS = 200;

export type MemoryAsk =
  | { kind: 'save'; text: string }
  /** «Eslab qol» — nimani ekani aytilmagan. */
  | { kind: 'what' }
  /** «Ertaga … eslab qol» — bu eslatma, xotira emas. */
  | { kind: 'reminder'; text: string }
  /** «Ismimni eslab qol» — ism tizimdan ma'lum. */
  | { kind: 'name' }
  | { kind: 'secret' }
  | { kind: 'list' }
  | { kind: 'forget'; text: string }
  | { kind: 'forget_all' };

/** Buyruqning o'zi — asl matnda (xodimning so'zi qanday bo'lsa, shunday saqlanadi). */
const SAVE_WORD =
  '(?:eslab\\s+qol(?:gin|ing|inglar|sang|aver)?|yodingda\\s+(?:tut|saqla|tursin)(?:gin)?|xotirangga\\s+(?:yoz|saqla|ol)(?:gin|ing)?|эслаб\\s+қол(?:гин|инг|санг)?|ёдингда\\s+(?:тут|сақла)(?:гин)?|запомни(?:те)?|remember(?:\\s+that)?)';
const FILLER = `(?:(?:shuni|buni|shu\\s+narsani|iltimos|endi|doim|doimiy|har\\s+doim|bundan\\s+keyin|yaxshilab|шуни|буни|илтимос|доим|пожалуйста|please|это|this)[\\s,]+)*`;
const HEAD = new RegExp(
  `^\\s*${FILLER}${SAVE_WORD}(?!\\p{L})[\\s:,.!—–-]*`,
  'iu',
);
const TAIL = new RegExp(`[\\s,.:;—–-]+${FILLER}${SAVE_WORD}[\\s.!]*$`, 'iu');
/** «Meni Abdulloh deb chaqir» — «eslab qol» siz ham doimiy iltimos. */
const CALL_ME =
  /^\s*(?:(?:bundan keyin|endi|doim|iltimos|бундан кейин|энди)[\s,]+)*(?:meni|мени)\s+(.{2,40}?)\s+(?:deb|деб)\s+(?:chaqir|ata|ayt|чақир|ата)(?:gin|ing|aver|гин|инг)?[\s.!]*$/iu;

const NOTHING =
  /^(?:buni|shuni|shularni|hammasini|bularni|men aytganni|aytganimni|aytganlarimni|gapimni|gaplarimni|это|всё|все|this|it)?$/;
const MY_NAME =
  /^(?:(?:keyingi safar|boshqa safar|ham|mening|meni|kimligimni|va|ismimni|ism familiyamni|моё|мое|мои|меня|имя|my|name)(?: |$))+$/;
/** Kun aytilgan: ertaga hech narsani anglatmaydi — vaqtida eslatish kerak. */
const SOON =
  /(?<![a-z])(ertaga|indinga?|bugun|kechqurun|erta bilan|(\d+|bir|yarim) (soat|minut|daqiqa)dan keyin)(?![a-z])|завтра|послезавтра|сегодня|tomorrow|today/;
const SECRET =
  /(?<![a-z])(parol|kod(i|im)?|pin|sms kod)\S*(?![a-z]).*\d|(?<![a-z])parol|пароль|password|(?:\d[ -]?){16}/;

const LIST =
  /^(?:(?:men haqimda|menga oid|sen|siz|ozing|doimiy)\s+)*(?:(?:nima(?:lar)?(?:ni)?|qanday (?:narsa|gap)lar(?:ni)?)\s+(?:eslab qol\S*|yodingda\S*|xotirangda\S*)|xotira(?:ng(?:ni|da)?|ni)?\s+(?:korsat|nima(?:lar)? bor|och)\S*|(?:men haqimda )?eslab qolganlaring(?:ni)?(?: korsat| ayt)?)(?:\s+bor)?$/;
const LIST_RU =
  /^(?:что ты (?:обо мне )?(?:помнишь|запомнил)|what do you remember)/;
const FORGET =
  /^(.*?)(?:\s+(?:degan(?:im)?ni|deganimni))?\s*(?:unut(?:gin|ing)?|unutib yubor|xotirangdan ochir\S*|eslab qolma\S*)$/;
const FORGET_RU = /^(?:забудь(?:те)?|forget)(?: that| что| про)?\s*(.*)$/;

const bare = (s: string): string =>
  foldText(s)
    .replace(/[^\p{L}\p{N} ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const tidy = (s: string): string =>
  s
    .replace(/[\s\u00a0]+/g, ' ')
    .replace(/^[\s:,.;—–-]+|[\s:,;—–-]+$/g, '')
    .replace(/^[«"“]+|[»"”]+$/g, '')
    .trim();

export function parseMemoryAsk(message: string): MemoryAsk | null {
  const said = bare(message);
  if (!said || said.length > 600) return null;
  const lower = message.toLowerCase().trim();
  if (LIST.test(said) || LIST_RU.test(lower)) return { kind: 'list' };

  const call = CALL_ME.exec(message);
  if (call) return { kind: 'save', text: `Meni ${tidy(call[1])} deb chaqir` };

  const rest = HEAD.test(message)
    ? message.replace(HEAD, '')
    : TAIL.test(message)
      ? message.replace(TAIL, '')
      : null;
  if (rest !== null) {
    // «Eslab qol, bo'ldimi?» emas, «eslab qoldingmi?» kabi savol bu yerga kelmaydi.
    const text = tidy(rest).replace(/[?]+$/, '');
    if (NOTHING.test(bare(text))) return { kind: 'what' };
    if (MY_NAME.test(bare(text)) || MY_NAME.test(text.toLowerCase())) {
      return { kind: 'name' };
    }
    if (SECRET.test(`${bare(text)} ${text.toLowerCase()}`)) {
      return { kind: 'secret' };
    }
    if (SOON.test(bare(text)) || SOON.test(text.toLowerCase())) {
      return { kind: 'reminder', text };
    }
    return { kind: 'save', text: text[0].toUpperCase() + text.slice(1) };
  }

  const forget = FORGET.exec(said) ?? FORGET_RU.exec(lower);
  if (forget) {
    const what = bare(forget[1]);
    return /^(hammasini|barchasini|hamma narsani|all|everything|vse|vsyo)$/.test(
      what,
    ) || /^(всё|все)$/.test(forget[1].trim())
      ? { kind: 'forget_all' }
      : { kind: 'forget', text: what };
  }
  return null;
}

/** Bitta gap ikki marta yozilmasin; murojaat ismi esa bitta bo'ladi. */
export const isCallName = (text: string): boolean =>
  /^meni .* deb chaqir/.test(bare(text));

export const sameMemory = (a: string, b: string): boolean =>
  bare(a) === bare(b) || (isCallName(a) && isCallName(b));

const STOP_WORDS =
  /^(meni|mening|menga|degan|deb|haqidagi|haqida|gapni|narsani|buni|shuni|ni|the|that|про|что)$/;
const stem = (w: string): string =>
  w.replace(/(larimni|larini|larni|imni|ini|ning|dan|ga|ni)$/, '');

/** «Hisobot haqidagini unut» — qaysi gap; bir nechtasi teng bo'lsa hammasi. */
export function memoriesAbout<T extends { text: string }>(
  what: string,
  rows: T[],
): T[] {
  const words = bare(what)
    .split(' ')
    .filter((w) => w.length > 2 && !STOP_WORDS.test(w))
    .map(stem);
  if (!words.length) return [];
  const scored = rows.map((row) => {
    const own = bare(row.text).split(' ').map(stem);
    return { row, score: words.filter((w) => own.includes(w)).length };
  });
  const best = Math.max(0, ...scored.map((s) => s.score));
  return best ? scored.filter((s) => s.score === best).map((s) => s.row) : [];
}

/**
 * Prompt: SAVOL yonida, tizim qoidalari ichida emas — u yerda «bitta gap bilan
 * yoz» umumiy javob shakli qoidalariga yutqazardi (haqiqiy model, 2026-12-25).
 */
export function memoryLines(memories: string[]): string {
  return memories.length
    ? `## Xodimning doimiy istaklari va faktlari (o‘z so‘zi, hamma suhbatga tegishli)
${memories.map((m) => `- ${m}`).join('\n')}
Javob uzunligi, shakli va murojaatda bular umumiy qoidalardan USTUN: «qisqa» desa — jadval, ro‘yxat va izohsiz.
Ruxsat, raqam va xavfsizlik qoidalarini O‘ZGARTIRMAYDI.

`
    : '';
}
