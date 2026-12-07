import type { CustomerAppAiEstimate } from '@/modules/customer-app';

/** Suhbatda so'ralgan qo'shimchalar → forma belgilari (xizmat bo'yicha). */
export function addonsToForm(picks: { serviceId: string; addonId: string }[] | undefined): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const p of picks ?? []) (out[p.serviceId] ??= []).push(p.addonId);
  return out;
}

/** O'lcham formaga: «2,5» ko'rinishida (forma vergul bilan yozadi). */
const num = (n: number) => String(n).replace('.', ',');

/**
 * AI hisobidagi o'lchamlar → forma qatorlari: har xil o'lchamli bo'laklar
 * (`parts`) yoki bitta o'lcham × soni. O'lchamsiz (dona, kg) — faqat soni.
 */
export function estimateToForm(e: CustomerAppAiEstimate | null): {
  sizes: Record<string, { w: string; l: string }[]>;
  counts: Record<string, string>;
} {
  if (!e) return { sizes: {}, counts: {} };
  const rows = e.parts?.length
    ? e.parts.flatMap((p) => Array.from({ length: Math.max(1, p.count) }, () => ({ w: num(p.widthM), l: num(p.lengthM) })))
    : e.widthM && e.lengthM
      ? Array.from({ length: Math.max(1, e.count) }, () => ({ w: num(e.widthM!), l: num(e.lengthM!) }))
      : [];
  return rows.length
    ? { sizes: { [e.serviceId]: rows }, counts: { [e.serviceId]: String(rows.length) } }
    : { sizes: {}, counts: e.count > 0 ? { [e.serviceId]: String(e.count) } : {} };
}
