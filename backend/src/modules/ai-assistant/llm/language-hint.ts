/** Modelga javob tili: interfeys tili qaysi bo'lsa, AI ham shunda yozadi. */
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
