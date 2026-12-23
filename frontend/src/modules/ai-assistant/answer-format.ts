/**
 * AI javobi matnini ekranga tayyorlash. Sof — UI yo'q.
 */
import { isTableRow, isTableSeparator } from './answer-table';

const NBSP = ' ';

/**
 * Raqam qatorga BO'LINMASIN: «480 000 so‘m» tor panelda «480» va «000 so‘m»
 * bo'lib ikki qatorga tushardi (ekranda ko'rilgan). Raqam guruhlari va
 * raqamdan keyingi birlik bo'linmaydigan bo'shliq bilan bog'lanadi.
 */
export function keepNumbersTogether(text: string): string {
  return text
    .replace(/(\d) (?=\d{3}(?!\d))/g, `$1${NBSP}`)
    .replace(
      /(\d) (?=(so[‘'’`]?m|сўм|сум|UZS|ta|та|km|км|m²|kg|кг|kun|кун|дн|days?|daqiqa|дақиқа|мин|soat|соат|час|%)(?![\p{L}]))/gu,
      `$1${NBSP}`,
    );
}

/**
 * Oqim paytida CHALA jadvalni yashiradi: jadval faqat sarlavha + ajratuvchi
 * kelganda taniladi, undan oldin «| Xizmat | Buyum |» xom matn bo'lib
 * ko'rinib, keyin jadvalga sakrardi. Oxirgi yarim kelgan qator ham
 * yashiriladi. Tugagan javobga qo'llanmaydi.
 */
export function hidePartialTable(text: string): string {
  const lines = text.split('\n');
  let start = lines.length;
  while (start > 0 && lines[start - 1].trimStart().startsWith('|')) start -= 1;
  const run = lines.slice(start);
  if (run.length === 0) return text;
  const recognized = run.length >= 2 && isTableSeparator(run[1]);
  if (!recognized) return lines.slice(0, start).join('\n').trimEnd();
  const last = run[run.length - 1];
  if (run.length > 2 && !isTableRow(last)) {
    return lines.slice(0, -1).join('\n');
  }
  return text;
}

/**
 * Oxirgi qatorda HALI yozib bo'linmagan belgi: yolg'iz «-», «1.», «##» yoki
 * havolaning yarmi. U bir lahza oddiy matn bo'lib chiqib, keyin ro'yxat yoki
 * havolaga sakrardi. Faqat yozilayotgan matnga — tugaganiga emas.
 */
export function hidePartialMarkup(text: string): string {
  return text
    .replace(/(^|\n)[ \t]*(?:[-•*]|\d{1,2}[.)]|#{1,3})[ \t]*$/, '$1')
    .replace(/\[([^\]\n]*)\]\([^)\n]*$/, '$1');
}
