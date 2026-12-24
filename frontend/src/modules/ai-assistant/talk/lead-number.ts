/** Kartada katta chiqadigan raqam: oldidagi so'zlar — sarlavha, keyingisi — davomi. */
export type LeadNumber = { label: string; value: string; rest: string };

const plain = (s: string) => s.replace(/\*\*|`/g, '').trim();
/** Raqamdan boshlanadigan qisqa qalin yozuv: «12 450 000 so'm», «46 ta». */
const VALUE = /^[≈~+−-]?\s?\d[\d\s.,]*\s?(%|\p{L}[\p{L}'‘’ʻ]{0,8})?$/u;

/**
 * Javobning birinchi gapida BITTA qalin raqam bo'lsa — u katta ko'rsatiladi.
 * Ikki va undan ko'p bo'lsa — yo'q: qaysi biri asosiyligini ekran o'zicha hal
 * qilib, yuvilayotgan 5 tani «jami» qilib ko'rsatib qo'yishi mumkin edi.
 */
export function leadNumber(text: string): LeadNumber | null {
  const [first = '', ...others] = text.trim().split('\n');
  if (/^\s*([-*•|#]|\d+[.)])\s/.test(first)) return null;
  const bold = [...first.matchAll(/\*\*(.+?)\*\*/g)];
  const numeric = bold.filter((m) => /\d/.test(m[1]));
  if (numeric.length !== 1) return null;
  const hit = numeric[0];
  const value = hit[1].trim();
  if (value.length > 24 || !VALUE.test(value)) return null;
  const at = hit.index ?? 0;
  const before = first.slice(0, at);
  const after = first.slice(at + hit[0].length);
  const label = plain(before).replace(/[\s—–:,-]+$/u, '');
  // Oldida boshqa raqam yoki tugagan gap bo'lsa, sarlavhaga aylanmaydi.
  if (!label || label.length > 60 || /[.!?]\s|\d/.test(label)) return null;
  const tail = after.replace(/^[\s.,;:—–-]+/u, '');
  return {
    label,
    value,
    rest: [tail, ...others].join('\n').trim(),
  };
}
