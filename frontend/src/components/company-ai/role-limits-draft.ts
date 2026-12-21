import type { AiRoleLimit } from '@/modules/company-ai';
import { positionChoices, type PositionChoice } from '@/modules/users/position';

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

/**
 * Kartadagi qatorlar: yuvuvchi va qadoqlovchi — bitta «Tsex xodimi»
 * (egasi 2026-12-21). Bir xilligi SERVER qiymatidan: yozayotganda qator
 * birlashib, qo'ldan qochib ketmasin. Har xil saqlangan bo'lsa ikki qator
 * qoladi; saqlashda har biri o'z qiymati bilan qaytadi (`roleLimitsPayload`).
 */
export function roleLimitRows(roles: AiRoleLimit[]): PositionChoice[] {
  const value = (role: string) => {
    const r = roles.find((x) => x.role === role);
    return r ? (r.effective ?? r.limit) : null;
  };
  return positionChoices(
    roles.map((r) => r.role),
    (w, p) => value(w) === value(p),
  );
}

/** Qatorga yozilgan raqam — uning hamma rollariga. */
export function setRowLimit(
  form: RoleLimitsDraft,
  row: PositionChoice,
  text: string,
): RoleLimitsDraft {
  const next = { ...form };
  for (const role of row.roles) next[role] = text;
  return next;
}
