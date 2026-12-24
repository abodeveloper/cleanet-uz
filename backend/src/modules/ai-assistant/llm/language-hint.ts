/** Modelga javob tili: interfeys tili qaysi bo'lsa, AI ham shunda yozadi. */
const RU =
  /[ыщъэё]|(?<![а-я])(кто|что|как|где|когда|сколько|почему|какой|какие|какая|есть|нет|мне|можно|нужно|заказ|клиент|сегодня|вчера|завтра|покажи|скажи|дай)(?![а-я])/i;
const UZ =
  /[ўқғҳ]|(?<![а-я])(ким|нима|неча|нечта|канча|качон|каер|бугун|эртага|кеча|керак|бор|йук|менга|учун|билан|буюртма|мижоз|гилам)/i;

/**
 * Javob tili: xodim KIRILLDA yozgan bo'lsa — uning yozuvi (ruscha yoki o'zbek
 * kirili), aks holda interfeys tili. Lotinda yozilgani o'zgartirmaydi: inglizcha
 * interfeysli odam ham o'zbekcha so'z ishlatadi.
 */
export function answerLocale(message: string, ui: string): string {
  const cyr = (message.match(/[а-яёўқғҳ]/gi) ?? []).length;
  const lat = (message.match(/[a-z]/gi) ?? []).length;
  if (cyr < 4 || cyr <= lat * 2) return ui;
  if (UZ.test(message)) return 'uz-cyrl';
  if (RU.test(message)) return 'ru';
  return ui.startsWith('ru') || ui.includes('cyrl') ? ui : 'uz-cyrl';
}

export function languageHint(locale: string): string {
  if (locale.startsWith('uz-cyrl') || locale.includes('cyrl')) {
    return 'Javobni o‘zbek tilida, kirill yozuvida yozing.';
  }
  if (locale.startsWith('ru')) {
    return 'Отвечайте на русском языке, кратко и понятно.';
  }
  if (locale.startsWith('en')) {
    return 'Answer in clear, simple English.';
  }
  return 'Javobni o‘zbek tilida, lotin yozuvida yozing.';
}
