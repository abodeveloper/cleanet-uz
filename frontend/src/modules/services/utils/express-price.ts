import { toNumberValue } from '@/lib/number-format';
import { catalogUnitPrice } from './fulfillment-scope';

/**
 * Tezkor narx — faqat standartdan farq qilsa, aks holda `null`: narxi
 * kiritilmagan xizmat tezkor buyurtmada ham standart narxda. Serverdagi
 * `expressUnitPrice` bilan bir xil qoida.
 */
export function expressUnitPrice(service: { pricePerUnit: string; expressPricePerUnit?: string | null }): number | null {
  const of = (orderType: 'standard' | 'express') => Number(catalogUnitPrice(service, { fulfillmentMode: 'workshop', orderType }));
  const [standard, express] = [of('standard'), of('express')];
  return standard > 0 && express > 0 && express !== standard ? express : null;
}

/**
 * «Standartdan N % qimmat» — kataklarni BIR MARTA to'ldiradi, hech qayerda
 * sozlama bo'lib qolmaydi (kompaniyaga bitta foiz rad etilgan, 2026-12-01).
 * Qo'lda yozilgan narxga tegilmaydi; `filled` — shu yordamchining o'zi
 * yozgani: foiz o'zgartirilib qayta bosilsa, o'shalar yangilanadi.
 */
export function fillExpress(
  rows: { id: string; price: string; express?: string }[],
  percent: string,
  filled: Record<string, string> = {},
): Record<string, string> {
  const add = toNumberValue(percent) ?? 0;
  if (add <= 0) return {};
  const out: Record<string, string> = {};
  for (const r of rows) {
    const price = toNumberValue(r.price) ?? 0;
    if (price <= 0 || (r.express && r.express !== filled[r.id])) continue;
    const next = String(Math.round((price * (100 + add)) / 100));
    if (next !== r.express) out[r.id] = next;
  }
  return out;
}
