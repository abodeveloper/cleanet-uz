/**
 * OpenUI ba'zi matnni kodiga QOTIRGAN va sozlab bo'lmaydi: sana maydonidagi
 * «Select a date» va diagramma foizi `toFixed(1)` bilan («46.2%»). Blok ichida
 * ular foydalanuvchi tiliga keltiriladi: o'zbek/rus tilida foiz verguli bilan.
 * Sof — test qilinadi.
 */
export function localizeOpenUiText(
  text: string,
  opts: { selectDate: string; decimalComma: boolean },
): string {
  let out = text === 'Select a date' ? opts.selectDate : text;
  if (opts.decimalComma) out = out.replace(/(\d)\.(\d+)(\s?%)/g, '$1,$2$3');
  return out;
}
