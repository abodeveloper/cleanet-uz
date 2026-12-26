/** Mijoz yozgan miqdor matni (o'zbekcha — operator o'qiydi; Kabinetda kirillga o'giriladi). */
export function requestItemDetail(
  item: { count?: number; sizes?: { w: number; l: number }[] } | undefined,
  unit: string | null | undefined,
): string | null {
  if (!item) return null;
  const n = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');
  const sizes = (item.sizes ?? [])
    .filter((s) => s.w > 0 && s.l > 0)
    .slice(0, 20);
  // Soni o'lchamlardan ko'p bo'lishi mumkin: Kabinetda «3 ta gilam», o'lchami faqat
  // bittasiniki ma'lum («O'lchamini bilaman», 2026-12-01).
  if (sizes.length) {
    const pieces = Math.max(sizes.length, Math.round(item.count ?? 0));
    const unknown = pieces - sizes.length;
    const tail = unknown > 0 ? ` (${unknown} tasi o'lchamsiz)` : '';
    return `${pieces} ta, ${sizes.map((s) => `${n(s.w)}×${n(s.l)}`).join('; ')} m${tail}`;
  }
  if (item.count && item.count > 0)
    return `${item.count} ${unit === 'kg' ? 'kg' : 'ta'}`;
  return null;
}
