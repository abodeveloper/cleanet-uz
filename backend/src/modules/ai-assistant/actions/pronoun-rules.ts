/**
 * «Unga ertaga 11 da qo'ng'iroq rejala», «uni shoshilinch qil» — kim yoki
 * nima ekani OLDINGI javobdan. Faqat gap boshidagi olmosh va faqat bitta
 * aniq mijoz / buyurtma bo'lsa almashtiriladi: taxmin qilinmaydi. Sof.
 */
const TO_PERSON =
  /^\s*(?:unga|shunga|o[‘'`’ʻ]?shanga|(?:shu|o[‘'`’ʻ]?sha|bu) (?:mijoz|odam)ga|унга|шунга|шу мижозга)(?!\p{L})/iu;
const THE_ORDER =
  /^\s*(?:uni|shuni|buni|o[‘'`’ʻ]?shani|(?:shu|o[‘'`’ʻ]?sha|bu) (?:buyurtma|zakaz)ni|уни|шуни|буни|шу буюртмани)(?!\p{L})/iu;

export const hasPronoun = (message: string): boolean =>
  TO_PERSON.test(message) || THE_ORDER.test(message);

export function withSubject(
  message: string,
  subject: { person: string | null; order: string | null },
): string | null {
  if (TO_PERSON.test(message) && subject.person) {
    const phone = /^\+?\d/.test(subject.person);
    return message.replace(TO_PERSON, `${subject.person}${phone ? ' ' : ''}ga`);
  }
  if (THE_ORDER.test(message) && subject.order) {
    return message.replace(THE_ORDER, `№ ${subject.order} ni`);
  }
  return null;
}
