import type { AiRoleLimit } from '@/modules/company-ai';

/** Lavozim → maydondagi matn (sahifa draft'i). */
export type RoleLimitsDraft = Record<string, string>;

/** Server qiymatidan maydonlar: AMALDAGI raqam (Cleanet maksimumidan oshmaydi). */
export function roleLimitsDraft(
  roles: AiRoleLimit[] | undefined,
): RoleLimitsDraft {
  const out: RoleLimitsDraft = {};
  for (const r of roles ?? []) out[r.role] = String(r.effective ?? r.limit);
  return out;
}

/** Saqlanadigan raqamlar: noto'g'ri qiymat — amaldagisi, maksimumdan oshmaydi. */
export function roleLimitsPayload(
  roles: AiRoleLimit[],
  form: RoleLimitsDraft,
  ceiling: number,
): Record<string, number> {
  const limits: Record<string, number> = {};
  for (const r of roles) {
    const n = Math.round(Number(form[r.role]));
    const v = Number.isFinite(n) && n >= 0 ? n : (r.effective ?? r.limit);
    limits[r.role] = ceiling > 0 ? Math.min(v, ceiling) : v;
  }
  return limits;
}
