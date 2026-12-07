import { useQuery } from '@tanstack/react-query';
import { customerAppApi, type CustomerAppAiMessage, type CustomerAppAiTurn } from '@/modules/customer-app';

export const aiChatKey = ['customer-app', 'ai-chat'] as const;

/** Brauzerdagi Kabinetda AI suhbati yoqilganmi — «Savol berish» qayerga olib boradi. */
export function useAiChat(enabled: boolean) {
  return useQuery({
    queryKey: aiChatKey,
    queryFn: () => customerAppApi.aiChat(),
    enabled,
    staleTime: 60_000,
  });
}

export const aiWaitKey = ['customer-app', 'ai-wait'] as const;

export type AiWait = {
  /** Javobi kutilayotgan savol. */
  pending: CustomerAppAiMessage | null;
  notice: CustomerAppAiTurn['status'] | 'error' | null;
  /** Yuborilmay qolgan savol — yozish maydoniga qaytadi. */
  failed: string;
};
export const NO_WAIT: AiWait = { pending: null, notice: null, failed: '' };

/**
 * Kutish holati ekranda emas, KESHDA: model 10–45 s o'ylaydi, mijoz shu
 * orada boshqa bo'limga o'tib qaytsa «yozilmoqda» va savolning o'zi
 * yo'qolardi (2026-12-08). Server so'ralmaydi — qiymatni ekran yozadi.
 */
export function useAiWait(): AiWait {
  const { data } = useQuery({ queryKey: aiWaitKey, queryFn: () => NO_WAIT, enabled: false, initialData: NO_WAIT });
  return data;
}

/**
 * Savolni yozishmaga qo'shadi. Server uni javobdan OLDIN saqlaydi: kutish
 * paytida tarix qayta yuklansa savol allaqachon ichida — ikki marta chiqmasin.
 */
export function withQuestion(messages: CustomerAppAiMessage[], mine: CustomerAppAiMessage): CustomerAppAiMessage[] {
  const since = new Date(mine.at).getTime() - 60_000; // telefon soati biroz farq qilishi mumkin
  const saved = messages.some((m) => m.from === 'me' && m.text === mine.text && new Date(m.at).getTime() >= since);
  return saved ? messages : [...messages, mine];
}
