/**
 * Karta CHIQMAGAN javobda «pastdagi «Bajarish» ni bosing», «eslatma qo'ydim»
 * — yolg'on: model hech narsa bajara olmaydi (rol sinovi va owner xabari,
 * 2026-12-25). Bunday gap olib tashlanadi va buyruqni qanday yozish aytiladi.
 * Shartli gap («yozsangiz, karta chiqaraman») — rost, tegilmaydi.
 */
const A = "[‘'`’ʻ]?";
const PHANTOM = new RegExp(
  [
    `(pastdagi|quyidagi|ostidagi|chiqqan)[^.!?\\n]*(karta|bajarish)[^.!?\\n]*(bosing|tasdiqlang|tekshiring)`,
    `(tasdiq\\s+)?karta\\S*\\s+(pastda|ostida|quyida|hozir)\\s+(chiqadi|paydo)`,
    `karta(si)?\\s+(yangilandi|o${A}zgardi|tuzatildi)`,
    `(karta|taklif)(si|ngiz|i)?\\s+(tayyor|chiqdi|chiqardim|tayyorladim)`,
    `«?bajarish»?[^.!?\\n]{0,25}\\s(bosing|bossangiz)`,
    `(eslatma|kuzatuv|xabar|vaqt|qo${A}ng${A}iroq|haydovchi|buyurtma|izoh|muddat)\\S*[^.!?\\n]*\\s(qo${A}ydim|yubordim|o${A}zgartirdim|belgiladim|biriktirdim|rejalashtirdim|ochdim|yozib qo${A}ydim|ko${A}chirdim)(?!\\p{L})`,
    '(нажмите|нажми)[^.!?\\n]*(выполнить|карточк|кнопк[уи] ниже)|карточка (готова|ниже)|(напоминание|сообщение|наблюдение)[^.!?\\n]*(поставил|отправил|создал)(?!\\p{L})',
    'пастдаги[^.!?\\n]*(карта|бажариш)[^.!?\\n]*босинг|карта(си)?\\s+(тайёр|чиқди)',
    "(press|click|tap)[^.!?\\n]*(do it|card below|button below)|card is ready|i(\\u2019|')?ve (set|sent|scheduled|assigned)",
  ].join('|'),
  'iu',
);
/**
 * «Yo'lga chiqqaningiz belgilandi» — AI hech narsa belgilamaydi. Faqat BAZADAN
 * ma'lumot olinmagan javobda: «bugun 5 ta ishingiz yozildi» — rost ma'lumot.
 */
const PASSIVE = new RegExp(
  `\\p{L}+(ingiz|gizni?|ganingiz)\\s+(\\S+\\s+){0,3}(belgilandi|yozildi|qayd etildi|saqlandi|yuborildi|o${A}zgartirildi|qo${A}yildi)(?!\\p{L})`,
  'iu',
);
const CONDITIONAL =
  /(yozsangiz|aytsangiz|desangiz|bersangiz|so[‘'`’]?rasangiz|tasdiqlasangiz|если|when you|if you|ёзсангиз|айтсангиз)/iu;

const NOTE = {
  uz: 'Karta chiqmadi, ya’ni hali hech narsa bajarilmadi. Buyruqni bitta aniq gap bilan yozing, masalan: «№ 12 ni shoshilinch qil» yoki «ertaga soat 10 da … eslat».',
  cyrl: 'Карта чиқмади, яъни ҳали ҳеч нарса бажарилмади. Буйруқни битта аниқ гап билан ёзинг, масалан: «№ 12 ни шошилинч қил» ёки «эртага соат 10 да … эслат».',
  ru: 'Карточка не появилась, то есть пока ничего не сделано. Напишите команду одним точным предложением, например: «сделай № 12 срочным».',
  en: 'No card appeared, so nothing has been done yet. Write the command as one clear sentence, for example: “make № 12 urgent”.',
};

export function withoutPhantomCard(
  answer: string,
  locale: string,
  /** Javob bazadagi ma'lumotga tayangan. */
  fromData = false,
): string {
  let hit = false;
  // Tarixdagi ichki belgi («(Tasdiq kartasi: HALI …)») — model takrorlaydi.
  answer = answer.replace(/^[ \t]*\(Tasdiq kartasi[^\n]*\)[ \t]*\n?/gimu, '');
  const lines = answer.split('\n').map((line) => {
    const head = /^\s*(?:[-*•]|\d+[.)])\s+/.exec(line)?.[0] ?? '';
    const kept = line
      .slice(head.length)
      .split(/(?<=[.!?])\s+/)
      .filter((s) => {
        const bad =
          (PHANTOM.test(s) || (!fromData && PASSIVE.test(s))) &&
          !CONDITIONAL.test(s);
        if (bad) hit = true;
        return !bad;
      })
      .join(' ');
    return kept.trim() ? head + kept : line.trim() ? null : line;
  });
  if (!hit) return answer.trimEnd();
  const lang = locale.includes('cyrl')
    ? 'cyrl'
    : locale.startsWith('ru')
      ? 'ru'
      : locale.startsWith('en')
        ? 'en'
        : 'uz';
  const rest = lines
    .filter((l): l is string => l !== null)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return [NOTE[lang], rest].filter(Boolean).join('\n\n');
}
