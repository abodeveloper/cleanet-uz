/**
 * Yorliqdagi BUYUM nomi xizmat nomidan: «Gilam yuvish» → «Gilam». Yorliq
 * buyumga yopishadi va unda xizmat emas, buyum yozilishi kerak. Alohida
 * «buyum turi» maydoni yo'q, shuning uchun oxiridagi amal so'zi olib
 * tashlanadi; tanilmasa nom o'zgarmaydi (xato nomdan to'liq nom yaxshi).
 */
const ACTION_SUFFIX =
  /\s+(?:kimyoviy\s+tozalash|quruq\s+tozalash|yuvish|tozalash|dazmollash|ювиш|тозалаш)$/iu;

export function itemNameFromService(serviceName: string | null): string | null {
  const name = serviceName?.trim();
  if (!name) return null;
  const stripped = name.replace(ACTION_SUFFIX, '').trim();
  if (!stripped) return name;
  return stripped.charAt(0).toLocaleUpperCase('uz') + stripped.slice(1);
}
