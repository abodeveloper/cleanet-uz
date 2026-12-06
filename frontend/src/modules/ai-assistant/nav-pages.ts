import { getNavItems, isNavGroup } from '@/lib/role-access';
import type {
  ActionPermissions,
  AllowedActions,
  NavFlags,
} from '@/lib/role-access';
import type { UserRole } from '@/stores/auth-store';
import type { AssistantPage } from './api';

/**
 * AI yordamchiga yuboriladigan sahifa lug‘ati — foydalanuvchi menyusining
 * AYNAN o‘zi (`getNavItems`, sidebar bilan bir manbadan).
 *
 * Nega frontenddan yuboriladi: backendda menyuning qo‘lda nusxasi saqlansa,
 * u muqarrar eskirib qoladi va model menyuda yo‘q sahifani aytadi
 * (masalan haydovchiga «Mening hisobotim» — u faqat marshrut, menyu bandi emas)
 * yoki nomni boshqa tilda/boshqacha yozadi. Menyu esa rol, til va platformaga
 * qarab shu yerda allaqachon to‘g‘ri hisoblangan.
 */
export type AssistantNavPage = { href: string; labelKey: string };

/**
 * Menyuning tekis ro‘yxati (tarjima qilinmagan kalitlar bilan).
 * Javob matnidagi nomni havolaga aylantirish shu ro‘yxat bo‘yicha cheklanadi:
 * menyuda yo‘q sahifaga havola berilmasligi kerak — marshrut ochilsa ham.
 */
export function getAssistantNavPages(
  role: UserRole | undefined,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
  flags?: NavFlags,
): AssistantNavPage[] {
  const pages: AssistantNavPage[] = [];

  const add = (item: { to: string; labelKey: string }) => {
    if (pages.some((p) => p.href === item.to)) return;
    pages.push({ href: item.to, labelKey: item.labelKey });
  };

  for (const entry of getNavItems(role, perms, allowedActions, flags)) {
    // Ichma-ich menyu («SMS») — uning sahifalari.
    if (isNavGroup(entry)) entry.children.flatMap((c) => c.children ?? [c]).forEach(add);
    else add(entry);
  }

  return pages;
}

/** Backendga yuboriladigan ko‘rinish — joriy tildagi nomlar bilan. */
export function getAssistantPages(
  role: UserRole | undefined,
  t: (key: string) => string,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
  flags?: NavFlags,
): AssistantPage[] {
  return getAssistantNavPages(role, perms, allowedActions, flags)
    .map(({ href, labelKey }) => ({ href, label: t(labelKey).trim() }))
    .filter((page) => page.label && page.label !== page.href);
}
