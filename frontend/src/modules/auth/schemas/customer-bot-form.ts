import type { CustomerBotSettingsDto } from '../api/auth.api';
import type { CompanySettingsFormData } from './auth.schema';

function clockOf(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

/**
 * Mijoz boti sozlamasi → forma. Ish vaqti kiritilmagan bo'lsa Du–Sha
 * 09:00–18:00 taklif. Web va mobil BITTA funksiyadan: mobil formada bu
 * maydon yo'q edi va korxona sozlamasini saqlash `customerBot.ordering`
 * da yiqilardi.
 */
export function readCustomerBotForm(
  stored?: CustomerBotSettingsDto,
): CompanySettingsFormData['customerBot'] {
  return {
    ordering: stored?.ordering ?? true,
    rating: stored?.rating ?? true,
    staffName: stored?.staffName ?? true,
    hoursEnabled: Boolean(stored?.hours),
    days: stored?.hours?.days ?? [1, 2, 3, 4, 5, 6],
    open: clockOf(stored?.hours?.open ?? 540),
    close: clockOf(stored?.hours?.close ?? 1080),
    welcomeUz: stored?.welcome?.uz ?? '',
    welcomeRu: stored?.welcome?.ru ?? '',
    welcomePhoto: stored?.welcomePhoto ?? null,
    descriptionRu: stored?.descriptionRu ?? '',
    aiEnabled: stored?.ai?.enabled ?? false,
    aiNudge: stored?.ai?.nudge ?? true,
    aiFaq: stored?.ai?.faq ?? [],
    aiFoundedYear: stored?.ai?.foundedYear ? String(stored.ai.foundedYear) : '',
    aiLandmark: stored?.ai?.landmark ?? '',
    cabinetLogo: stored?.cabinet?.logo ?? 'auto',
    cabinetColor: stored?.cabinet?.color ?? null,
    sloganUz: stored?.cabinet?.slogan?.uz ?? '',
    sloganRu: stored?.cabinet?.slogan?.ru ?? '',
    taglineUz: stored?.cabinet?.tagline?.uz ?? '',
    taglineRu: stored?.cabinet?.tagline?.ru ?? '',
    aboutUz: stored?.cabinet?.about?.uz ?? '',
    aboutRu: stored?.cabinet?.about?.ru ?? '',
  };
}
