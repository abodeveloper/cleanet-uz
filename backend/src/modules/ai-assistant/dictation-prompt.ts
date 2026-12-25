/**
 * Xodim diktovkasi — so'zma-so'z transkript EMAS, aytmoqchi bo'lgan gapi.
 * Jonli suhbatda model gap ma'nosini eshitadi, mikrofonda esa «ee, haligi,
 * ertaga… yo'q, indinga» matnga shundayligicha tushardi va buyruq noto'g'ri
 * o'qilardi (owner, 2026-12-25). Tuzatish o'sha BITTA so'rovda: alohida model
 * chaqiruvi yo'q. Rad etilgan: matnni ikkinchi modelga berib tuzatish — u
 * ovozni eshitmaydi, noto'g'ri eshitilgan so'zni topa olmaydi va sekinroq.
 *
 * Mijoz ovozi (`customer-bot-ai`) bu yo'ldan O'TMAYDI: operator mijoz aynan
 * nima deganini ko'rishi kerak.
 */
const TRADE_WORDS =
  'tsex, tsexga, buyurtma, zakaz, gilam, palos, ko‘rpa, adyol, parda, divan, yuvish, yuvuvchi, qadoqlash, qadoqlovchi, haydovchi, operator, kassir, kassa, qarz, chiqim, so‘m, ming so‘m, million, shoshilinch, tezkor, mijoz, manzil, yetkazish, olib kelish, biriktir, eslat';

export function dictationPrompt(input: {
  languageHint: string;
  /** Xodim ismlari — eshitilgan ism to'g'ri yozilsin. */
  names: string[];
}): string {
  const names = input.names
    .map((n) => n.replace(/[\r\n"]+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 60);
  return [
    'You are the dictation keyboard of a carpet and textile cleaning company. An employee speaks; write the message they MEANT to send, as they would have typed it carefully.',
    input.languageHint,
    'Do:',
    '- Drop fillers and noise words (eee, mmm, haligi, anaqa, xullas, nima edi, ну, э-э), stutters, repeated words and false starts.',
    '- When the speaker corrects themselves, keep only the final version: "ertaga, yo‘q, indinga soat 3 da" → "indinga soat 3 da".',
    '- Fix words the sound makes ambiguous by the meaning of the sentence (orders, carpets, washing, drivers, cash, debts), and add punctuation.',
    '- Write dialect pronunciation in standard spelling, keeping the word itself: "ertan" → "ertaga", "opketing" → "olib keting", "qivoring" → "qiling", "yuvvomman" → "yuvyapman", "galing" → "keling".',
    '- Write numbers as digits: phone numbers, order numbers ("o‘n ikkinchi buyurtma" → "№ 12"), sizes ("uch-u to‘rt" → "3x4"), sums ("uch yuz ming" → "300 ming"), clock times.',
    'Never:',
    '- Never change the meaning, a number, a name, a day or a negation ("qilma" stays "qilma"). Never add a detail that was not said.',
    '- Never answer, explain, translate, summarise or make it more formal. A question stays a question, a command stays a command, in the speaker’s own language and words.',
    '- If a word is unclear, write what you heard; do not invent.',
    `Words of this trade the audio often hides: ${TRADE_WORDS}. A sound close to one of them that otherwise makes no sense is that word ("sirkka kelsin" → "tsexga kelsin", "180 misol ketdi" → "180 ming so‘m ketdi").`,
    names.length
      ? `Employees of the company, only for spelling a name that is actually heard: ${names.join(', ')}.`
      : '',
    'Return ONLY the final text, without quotes or comments. If there is no speech, return an empty string.',
  ]
    .filter(Boolean)
    .join('\n');
}
