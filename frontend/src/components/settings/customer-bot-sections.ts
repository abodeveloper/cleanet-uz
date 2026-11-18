import {
  Bot,
  CalendarClock,
  Sparkles,
  Smartphone,
  type LucideIcon,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

/**
 * «Mijoz boti» — besh BO'LIM, bir vaqtda bittasi ko'rinadi (foydalanuvchi
 * bilan kelishilgan, 2026-11-17). Ilgari hammasi bitta ~4 500 px ustunda
 * edi: ulanish yo'riqnomasi, token, imkoniyatlar, AI, salomlashuv va
 * portfolio aralash turar, AI kartasida sozlama bilan suhbatlar jurnali
 * birga edi. Suhbatlar — alohida «AI suhbatlar» sahifasida
 * (`/bot-conversations`), sozlama emas. Bo'lim — URL'da (`section`), forma bitta: bo'lim almashganda
 * kiritilgan o'zgarish yo'qolmaydi, «Saqlash» pastda (`UnsavedChangesBar`).
 */
export const CUSTOMER_BOT_SECTIONS = [
  { id: 'connect', icon: Bot },
  { id: 'customer', icon: Smartphone },
  { id: 'orders', icon: CalendarClock },
  { id: 'ai', icon: Sparkles },
] as const satisfies ReadonlyArray<{ id: string; icon: LucideIcon }>;

export type CustomerBotSectionId = (typeof CUSTOMER_BOT_SECTIONS)[number]['id'];

/** Bo'lim URL'dan; yo'q bo'lsa — bot ulanmagan bo'lsa «Ulanish», aks holda «Mijoz ko'radi». */
export function useCustomerBotSection(connected: boolean) {
  const [params, setParams] = useSearchParams();
  const raw = params.get('section');
  const section: CustomerBotSectionId = CUSTOMER_BOT_SECTIONS.some(
    (s) => s.id === raw,
  )
    ? (raw as CustomerBotSectionId)
    : connected
      ? 'customer'
      : 'connect';
  const setSection = (next: CustomerBotSectionId) => {
    const p = new URLSearchParams(params);
    p.set('section', next);
    setParams(p, { replace: true });
  };
  return [section, setSection] as const;
}


export type BotStatus = 'ok' | 'error' | 'pending' | 'off';
