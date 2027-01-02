import type { GuideStep } from './types';

type Translate = (key: string, params?: Record<string, string>) => string;

/** Tugma nomining chegarasi — ekranda qalin chiziladi, oddiy matnda ko'rinmaydi. */
const OPEN = '\uE000';
const CLOSE = '\uE001';

/** «Mashinadagilarni topshirish (3)» — son tugmaning o'zida, matnda kerak emas. */
const withoutCount = (label: string) => label.replace(/\s*\(\{\{\w+\}\}\)/g, '');

/** «Yuvildi»ni bekor qilish — nomning o'zida qo'shtirnoq bor, ikkinchisi chalkashtiradi. */
const quoted = (label: string) => (label.includes('«') ? label : `«${label}»`);

/** Qadam matni, tugma nomlari belgilangan holda. */
export function guideStepText(t: Translate, baseKey: string, step: GuideStep): string {
  const names = Object.fromEntries(
    Object.entries(step.names ?? {}).map(([name, key]) => [
      name,
      `${OPEN}${quoted(withoutCount(t(key)))}${CLOSE}`,
    ]),
  );
  return t(`${baseKey}.${step.key}`, names);
}

/** Ekran uchun bo'laklar: qaysi biri tugma nomi. */
export function guideTextParts(text: string): { text: string; strong: boolean }[] {
  return text
    .split(/(\uE000[^\uE001]*\uE001)/)
    .filter(Boolean)
    .map((part) =>
      part.startsWith(OPEN) ? { text: part.slice(1, -1), strong: true } : { text: part, strong: false },
    );
}

/** AI bilimi uchun oddiy matn. */
export const guidePlainText = (text: string) => text.replace(/[\uE000\uE001]/g, '');
