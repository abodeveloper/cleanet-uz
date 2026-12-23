/** «28 sentabr 2026» + «30 sentabr 2026» → «28–30 sentabr» (yil va oy takrorlanmaydi). */
export function compactRange(from: string, to: string): string {
  const a = parts(from);
  const b = parts(to);
  if (a.length !== 3 || b.length !== 3) return `${from} — ${to}`;
  if (a[1] === b[1] && a[2] === b[2]) return `${a[0]}–${b[0]} ${b[1]}`;
  if (a[2] === b[2]) return `${a[0]} ${a[1]} – ${b[0]} ${b[1]}`;
  return `${from} — ${to}`;
}

/** Ruscha sana oxiridagi «г.» hisobga olinmaydi. */
const parts = (date: string) => date.replace(/\s*г\.$/, '').split(/\s/);
