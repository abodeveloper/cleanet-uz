/**
 * Joy nomini ikki qatorga bo'lish (web va mobil): birinchi qism — eng aniq
 * (ko'cha yoki mahalla), qolgani — ostidagi kulrang qator. Uzun nom bitta
 * qatorga sig'may, ikonka ostiga o'ralib ketardi (foydalanuvchi ko'rsatgan).
 */
export function splitPlaceName(name: string | null | undefined): { primary: string; secondary: string | null } | null {
  const parts = (name ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  return { primary: parts[0], secondary: parts.length > 1 ? parts.slice(1).join(' · ') : null };
}
