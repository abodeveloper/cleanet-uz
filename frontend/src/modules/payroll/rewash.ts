import type { WorkRole } from './types';

/** Qayta yuvish jarimasi faqat sex (yuvuvchi/qadoqlovchi) uchun. */
export function isRewashRole(role: string | null | undefined): boolean {
  return role === 'washer' || role === 'packager';
}

export function rewashApplicableForRole(
  role: WorkRole | string | null | undefined,
  flag?: boolean | null,
): boolean {
  if (typeof flag === 'boolean') return flag;
  return isRewashRole(role);
}
