import type { AssistantActionState } from './actions';
import type { AssistantTurn } from './api';

/** Suhbat xabarining modelga kerak qismi (do'kondagi xabar shu shaklga mos). */
type Turn = {
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
  /** Karta natijasi — o'sha kartaning `cards` ida bor, ikkinchi marta ketmaydi. */
  result?: boolean;
  stopped?: boolean;
  links?: Array<{ label: string }>;
  actions?: Array<{
    state?: AssistantActionState;
    note?: string;
    type?: string;
    about?: string;
  }>;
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
      .filter((m) => !m.isError && !m.result && m.text.trim())
      // Boshida aytilgan ism va manzil ham borsin; qancha va qanday qisqartirib
      // modelga berishni server hal qiladi (`dialog-memory.ts`).
      .slice(-24)
      .map((m) => ({
        role: m.role,
        // Server 2000 belgidan uzunini rad etadi: uzun tahlildan keyingi savol
        // xato bilan qaytardi.
        text: m.text.slice(0, 2000),
        // Javobda tilga olingan buyurtma/mijozlar — «ularga…» savoli uchun.
        ...(m.links?.length
          ? { refs: m.links.slice(0, 10).map((l) => l.label.slice(0, 60)) }
          : {}),
        // Tugma bosilgani faqat ekranda ko'rinardi: «buyurtma yaratildimi?»
        // desa AI «hali tasdiqlanmagan» deb o'ylardi (owner, 2026-12-25).
        ...(m.actions?.length
          ? {
              cards: m.actions
                // Tuzatilgan (eskirgan) karta modelni adashtirmasin; buyurtma
                // ochish suhbatining zanjiri esa unga tayanadi.
                .filter((a) => a.state !== 'replaced' || a.type === 'create_order_draft')
                .slice(0, 5)
                .map((a) => ({
                // «Bajarilmoqda» — natija hali noma'lum.
                state: !a.state || a.state === 'running' || a.state === 'replaced' ? ('pending' as const) : a.state,
                ...(a.type ? { type: a.type } : {}),
                ...(a.note || a.about ? { text: (a.note || a.about)!.slice(0, 300) } : {}),
              })),
            }
          : {}),
      }))
  );
}
