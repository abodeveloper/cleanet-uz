/**
 * «Unga ertaga 11 da qo'ng'iroq rejala», «uni shoshilinch qil» — kim yoki
 * nima ekani OLDINGI javobdan. Faqat gap boshidagi olmosh va faqat bitta
 * aniq mijoz / buyurtma bo'lsa almashtiriladi: taxmin qilinmaydi. Sof.
 */
const TO_PERSON =
  /^\s*(?:unga|shunga|o[‘'`’ʻ]?shanga|(?:shu|o[‘'`’ʻ]?sha|bu) (?:mijoz|odam)ga|унга|шунга|шу мижозга)(?!\p{L})/iu;
const THE_ORDER =
  /^\s*(?:uni|shuni|buni|o[‘'`’ʻ]?shani|(?:shu|o[‘'`’ʻ]?sha|bu) (?:buyurtma|zakaz)ni|уни|шуни|буни|шу буюртмани)(?!\p{L})/iu;

/** «Unga ayt …» — javobda ism bilan aytilgan YAGONA xodim ham bo'lishi mumkin. */
export const saysToPerson = (message: string): boolean =>
  TO_PERSON.test(message);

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

/**
 * «Birinchisini shoshilinch qil», «ikkinchisi nega kechikdi» — oldingi
 * javobdagi RO'YXATNING shu qatori (rahbar suhbati sinovi, 2026-12-25: AI
 * raqamni qayta so'rardi). Faqat jadval yoki ro'yxat qatorlari sanaladi: gap
 * ichidagi raqam tartib bildirmaydi. Qatorda bitta raqam bo'lmasa yoki ro'yxat
 * undan qisqa bo'lsa — savol o'zgarmaydi, taxmin qilinmaydi.
 * «Ikkinchi buyurtma» bu yerda EMAS: u «№ 2» deb o'qiladi (`spokenOrderToDigits`).
 */
const ORDINALS = [
  /^(birinchi|биринчи|1)/iu,
  /^(ikkinchi|иккинчи|2)/iu,
  /^(uchinchi|учинчи|3)/iu,
  /^(to[‘'`’ʻ]?rtinchi|тўртинчи|4)/iu,
  /^(beshinchi|бешинчи|5)/iu,
];
const ORDINAL_REF =
  /(?<![\p{L}\d])(birinchi|ikkinchi|uchinchi|to[‘'`’ʻ]?rtinchi|beshinchi|биринчи|иккинчи|учинчи|тўртинчи|бешинчи|[1-5]-?(?:n?chi)?)(?:si|си)(ning|ni|ga|dan|нинг|ни|га|дан)?(?!\p{L})/iu;

/** Javobdagi ro'yxat qatorlarining buyurtma raqamlari, tartibi bilan. */
export function listedOrders(answer: string): string[] {
  const lines = answer.split('\n').map((l) => l.trim());
  // Jadval bo'lsa — faqat u: ostidagi izoh qatorlari tartibni buzmasin.
  const table = lines.filter((l) => /^\|.*№\s*\d/.test(l));
  const rows = (table.length > 1 ? table : lines)
    .filter((l) => /^(\||[-•*]\s|\d{1,2}[.)]\s)/.test(l))
    .map((l) => [...l.matchAll(/№\s*(\d{1,8})/g)].map((m) => m[1]));
  // Sarlavha qatorida raqam yo'q — tashlanadi; boshqa hamma qatorda bittadan.
  const numbered = rows.filter((r) => r.length > 0);
  if (numbered.some((r) => new Set(r).size > 1)) return [];
  const list = numbered.map((r) => r[0]);
  return new Set(list).size === list.length ? list : [];
}

export function withListedOrder(message: string, answer: string): string {
  if (/№/.test(message)) return message;
  const m = ORDINAL_REF.exec(message);
  if (!m) return message;
  const list = listedOrders(answer);
  if (list.length < 2) return message;
  const ref = list[ORDINALS.findIndex((re) => re.test(m[1]))];
  if (!ref) return message;
  return message.replace(ORDINAL_REF, `№ ${ref}${m[2] ? ` ${m[2]}` : ''}`);
}
