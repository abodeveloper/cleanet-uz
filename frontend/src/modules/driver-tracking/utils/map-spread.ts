/**
 * Ustma-ust tushgan belgilarni yoyish — EKRAN pikselida, sof.
 *
 * Logistika xaritasida haydovchilar ko'pincha bitta joyda (sex oldida)
 * turadi va belgilari bir-birini to'liq yopadi — ulardan birini bosib
 * bo'lmasdi. Joyni o'zgartirib bo'lmaydi (bu yolg'on bo'lardi), shuning
 * uchun faqat KO'RINISH suriladi: bir-biriga `minPx` dan yaqin belgilar
 * guruhga yig'iladi va guruh markazi atrofida doira bo'ylab joylashadi.
 * Masshtab yaqinlashganda ular o'z-o'zidan ajraladi va siljish nolga
 * tushadi.
 */
export type ScreenPoint = { id: string; x: number; y: number };

export function spreadOffsets(
  points: ScreenPoint[],
  minPx = 34,
): Map<string, { dx: number; dy: number }> {
  const out = new Map<string, { dx: number; dy: number }>();
  // Guruhlash — zanjir bo'yicha (A yaqin B, B yaqin C → bitta guruh).
  const parent = points.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const a = points[i];
      const b = points[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < minPx) parent[find(i)] = find(j);
    }
  }
  const groups = new Map<number, ScreenPoint[]>();
  points.forEach((p, i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), p]);
  });
  for (const group of groups.values()) {
    if (group.length < 2) {
      for (const p of group) out.set(p.id, { dx: 0, dy: 0 });
      continue;
    }
    // Tartib barqaror bo'lsin (yangilanishda belgilar o'rin almashmasin).
    const sorted = [...group].sort((a, b) => a.id.localeCompare(b.id));
    const cx = sorted.reduce((s, p) => s + p.x, 0) / sorted.length;
    const cy = sorted.reduce((s, p) => s + p.y, 0) / sorted.length;
    // Doira shunday kattaki, qo'shni belgilar orasi kamida `minPx`.
    const r = Math.max(minPx * 0.75, (minPx * sorted.length) / (2 * Math.PI));
    sorted.forEach((p, k) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * k) / sorted.length;
      out.set(p.id, {
        dx: Math.round(cx + r * Math.cos(angle) - p.x),
        dy: Math.round(cy + r * Math.sin(angle) - p.y),
      });
    });
  }
  return out;
}
