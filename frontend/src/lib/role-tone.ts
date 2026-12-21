/** Rol uchun rangli badge stil (jadval va filtrlar). */
export const ROLE_TONE: Record<string, string> = {
  washer: 'bg-sky-100 text-sky-700 dark:bg-sky-400/12 dark:text-sky-300',
  packager: 'bg-primary/10 text-primary',
  driver:
    'bg-violet-100 text-violet-700 dark:bg-violet-400/12 dark:text-violet-300',
  on_site_washer:
    'bg-cyan-100 text-cyan-700 dark:bg-cyan-400/12 dark:text-cyan-300',
  operator:
    'bg-amber-100 text-amber-700 dark:bg-amber-400/12 dark:text-amber-300',
  cashier:
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/12 dark:text-emerald-300',
  company_admin: 'bg-muted text-muted-foreground',
  super_admin: 'bg-muted text-muted-foreground',
};

export function roleToneClass(role: string | null | undefined): string {
  if (!role) return 'bg-muted text-muted-foreground';
  return ROLE_TONE[role] ?? 'bg-muted text-muted-foreground';
}

/**
 * Lavozim badge'i: yuvuvchi va qadoqlovchi bitta «Tsex xodimi» — rangi ham
 * bitta (`modules/users/position.ts`). Ish tarixida `roleToneClass`.
 */
export function positionToneClass(role: string | null | undefined): string {
  return roleToneClass(role === 'packager' ? 'washer' : role);
}
