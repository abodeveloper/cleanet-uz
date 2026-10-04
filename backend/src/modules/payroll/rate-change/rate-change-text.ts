import { formatSom } from '../../../common/utils/money.util';
import type { WorkRateDiff } from './rate-change-rules';

/**
 * Tarif o'zgarishining O'ZBEKCHA matni — faqat Telegram/push va saqlangan
 * zaxira matn uchun. Ilovada matn frontendda, foydalanuvchi tilida
 * chiziladi (`modules/payroll/rate-changes.ts` → `describeRateDiff`),
 * shuning uchun xabarga XOM farq ham qo'shiladi.
 */

const SIDE_UZ: Record<string, string> = {
  wash: 'yuvish',
  pack: 'qadoqlash',
  on_site: 'joyida yuvish',
};

const UNIT_UZ: Record<string, string> = {
  sq_meter: 'm²',
  piece: 'dona',
  kg: 'kg',
};

const FIELD_UZ: Record<string, string> = {
  percent: 'Ish foizi',
  packPercent: 'Qadoqlash foizi',
  driverPickupPercent: 'Olib kelish foizi',
  driverDeliveryPercent: 'Yetkazish foizi',
  driverPickupFee: 'Olib kelish safari uchun',
  driverDeliveryFee: 'Yetkazish safari uchun',
  operatorCommissionPercent: 'Buyurtma foizi',
  operatorPerOrder: 'Har buyurtma uchun',
  operatorMinOrderAmount: 'Minimal buyurtma summasi',
};

const MODEL_UZ: Record<string, string> = {
  per_unit: "birlik bo'yicha (m², dona)",
  percent: 'foiz',
};

const num = (v: unknown) =>
  typeof v === 'number' ? v.toLocaleString('ru-RU').replace(/,/g, '.') : '—';

export function rateDiffLabelUz(diff: WorkRateDiff): string {
  if (diff.field === 'model') {
    if (diff.to === 'off') return "Ish bo'yicha haq hisoblanmaydi";
    if (diff.from === 'off' || diff.from == null) {
      return typeof diff.to === 'string' && MODEL_UZ[diff.to]
        ? `Ish bo'yicha haq hisoblanadi: ${MODEL_UZ[diff.to]}`
        : "Ish bo'yicha haq hisoblanadi";
    }
    return `Hisoblash usuli: ${MODEL_UZ[String(diff.from)] ?? diff.from} → ${MODEL_UZ[String(diff.to)] ?? diff.to}`;
  }
  if (diff.field === 'unit') {
    const side = diff.side ? SIDE_UZ[diff.side] : null;
    const unit = diff.unitType ? UNIT_UZ[diff.unitType] : null;
    const name = side ? `${diff.serviceName} (${side})` : diff.serviceName;
    const money = (v: unknown) => (typeof v === 'number' ? formatSom(v) : '—');
    return `${name}: ${money(diff.from)} → ${money(diff.to)}${unit ? `/${unit}` : ''}`;
  }
  const label =
    diff.field === 'percent' && diff.side
      ? `${capitalize(SIDE_UZ[diff.side] ?? diff.side)} foizi`
      : (FIELD_UZ[diff.field] ?? diff.field);
  if (
    diff.field === 'operatorPerOrder' ||
    diff.field === 'operatorMinOrderAmount' ||
    diff.field === 'driverPickupFee' ||
    diff.field === 'driverDeliveryFee'
  ) {
    const money = (v: unknown) => (typeof v === 'number' ? formatSom(v) : '—');
    return `${label}: ${money(diff.from)} → ${money(diff.to)}`;
  }
  return `${label}: ${num(diff.from)}% → ${num(diff.to)}%`;
}

function capitalize(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}
