import {
  Bot,
  CalendarClock,
  Send,
  Sparkles,
  Smartphone,
  type LucideIcon,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

/**
 * «Mijoz boti» — besh BO'LIM, bir vaqtda bittasi ko'rinadi. 2026-12-23 gacha
 * to'rtta edi: «Mijoz ko'radi» da bot va Kabinet aralash turar, qaysi matn
 * qayerda chiqishi bilinmasdi — u «Telegram bot» va «Kabinet» ga bo'lindi
 * (egasi tasdiqlagan chizma). Suhbatlar — `/order-requests`, sozlama emas.
 * Bo'lim — URL'da (`section`), forma bitta: bo'lim almashganda kiritilgan
 * o'zgarish yo'qolmaydi, «Saqlash» pastda (`UnsavedChangesBar`).
 */
export const CUSTOMER_BOT_SECTIONS = [
  { id: 'connect', icon: Bot },
  { id: 'bot', icon: Send },
  { id: 'kabinet', icon: Smartphone },
  { id: 'orders', icon: CalendarClock },
  { id: 'ai', icon: Sparkles },
] as const satisfies ReadonlyArray<{ id: string; icon: LucideIcon }>;

export type CustomerBotSectionId = (typeof CUSTOMER_BOT_SECTIONS)[number]['id'];

/** Saqlab qo'yilgan eski havola (`?section=customer`). */
const LEGACY_SECTIONS: Record<string, CustomerBotSectionId> = { customer: 'bot' };

export const customerBotHref = (section: CustomerBotSectionId) =>
  `/settings?tab=customer-bot&section=${section}`;

/** Bo'lim URL'dan; yo'q bo'lsa — bot ishlamasa «Ulanish», aks holda «Telegram bot». */
export function useCustomerBotSection(connected: boolean) {
  const [params, setParams] = useSearchParams();
  const raw = params.get('section') ?? '';
  const known = CUSTOMER_BOT_SECTIONS.find((s) => s.id === raw)?.id ?? LEGACY_SECTIONS[raw];
  const section: CustomerBotSectionId = known ?? (connected ? 'bot' : 'connect');
  const setSection = (next: CustomerBotSectionId) => {
    const p = new URLSearchParams(params);
    p.set('section', next);
    setParams(p, { replace: true });
  };
  return [section, setSection] as const;
}

export type BotStatus = 'ok' | 'error' | 'off';
