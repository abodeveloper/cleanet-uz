import type { AssistantTurn } from './api';

/** Suhbat xabarining modelga kerak qismi (do'kondagi xabar shu shaklga mos). */
type Turn = {
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
  stopped?: boolean;
  links?: Array<{ label: string }>;
};

/**
 * To'xtatilgan savol tarixda JAVOBSIZ qolsa, model yangi savolga emas, o'shanga
 * javob yozardi (2026-12-24: ovozli suhbatda gapini bo'lganda har safar
 * uchraydi). Savolning o'zi qoladi — «faqat sonini ayt» unga tayanadi.
 */
export const STOPPED_NOTE = '(Javob to‘xtatildi. Bu savolga javob kerak emas.)';

/** Modelga beriladigan suhbat: xatosiz, oxirgi xabarlar. */
export function historyOf(messages: Turn[]): AssistantTurn[] {
  return (
    messages
      .map((m) =>
        m.stopped && !m.text.trim() ? { ...m, text: STOPPED_NOTE } : m,
      )
      .filter((m) => !m.isError && m.text.trim())
      // Buyurtma suhbati (kim → ism → tafsilot → tuzatish) shuncha xabar bo'ladi.
      .slice(-12)
      .map((m) => ({
        role: m.role,
        text: m.text,
        // Javobda tilga olingan buyurtma/mijozlar — «ularga…» savoli uchun.
        ...(m.links?.length
          ? { refs: m.links.slice(0, 10).map((l) => l.label.slice(0, 60)) }
          : {}),
      }))
  );
}
