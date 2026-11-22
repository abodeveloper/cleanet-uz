/**
 * Yorliqdagi BUYUM nomi xizmat nomidan: «Gilam yuvish» → «Gilam». Yorliq
 * buyumga yopishadi va unda xizmat emas, buyum yozilishi kerak. Server
 * xizmatning `itemName` ini yuboradi — u ustun; eski javobda oxiridagi amal
 * so'zi olib tashlanadi; tanilmasa nom o'zgarmaydi (xato nomdan to'liq nom yaxshi).
 */
const ACTION_SUFFIX =
  /\s+(?:kimyoviy\s+tozalash|quruq\s+tozalash|yuvish|tozalash|dazmollash|ювиш|тозалаш)$/iu;

export function itemNameFromService(
  serviceName: string | null,
  /** Xizmatning O'Z buyum nomi (`services.item_name`) — bo'lsa shu. */
  itemName?: string | null,
): string | null {
  if (itemName?.trim()) return itemName.trim();
  const name = serviceName?.trim();
  if (!name) return null;
  const stripped = name.replace(ACTION_SUFFIX, '').trim();
  if (!stripped) return name;
  return stripped.charAt(0).toLocaleUpperCase('uz') + stripped.slice(1);
}
