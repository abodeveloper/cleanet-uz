import { setOnlinePayProvider } from '@/i18n/online-pay-name';
import type { LeadDeclineReasons } from '@/modules/order-requests/utils/decline-reasons';
import type { AddonPricing } from '@/modules/services/utils/addon-pricing';
import type { ActiveServiceArea } from '@/modules/customers/service-area';
import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api';
import { useAuthStore } from '@/stores/auth-store';
import type { UserRole } from '@/stores/auth-store';
import {
  canAccessReadyOrders,
  canAccessWarehouse,
  canDoAction,
} from '@/lib/role-access';
import type {
  ActionPermissions,
  AllowedActions,
} from '@/modules/companies/action-permissions';
import type { CompanyFieldRules } from '@/lib/field-rules';
import { resolveNavigationApp, type NavigationApp } from '@/lib/geocode';

export interface CompanyBranding {
  name: string;
  logoUrl: string | null;
  waiverMaxAmount?: string;
  waiverCommentThreshold?: string;
  /** Hisoblangan amal huquqlari (rahbar doim ichida). */
  actionPermissions?: ActionPermissions;
  /** Joriy foydalanuvchi bajara oladigan amallar (userIds filtri bilan). */
  allowedActions?: AllowedActions;
  /** Hisoblangan maydon rejimlari (o'chirilgan / ixtiyoriy / majburiy). */
  fieldRules?: CompanyFieldRules;
  /** Ichki tartib-qoidalar bo'limi yoqilganmi. */
  internalRulesEnabled?: boolean;
  /** Qo'shimcha ishlar hisobi — donasiga narx faqat «alohida» da. */
  addonPricing?: AddonPricing;
  /** AI yordamchi yoqiqmi — super admin qarori. */
  aiEnabled?: boolean;
  /** Kabinetda «Bonus» QR bor — sarlavhada «Mijoz QR'i» tugmasi. */
  bonusProgramEnabled?: boolean;
  /** Har gilamga QR yorliq; yoqilsa skanerlash majburiy. */
  itemLabelsEnabled?: boolean;
  pickupContractRequired?: boolean;
  itemLabelBadLimit?: number;
  itemLabelBadWindowMinutes?: number;
  /** Davomat moduli yoqilganmi (default o'chiq). */
  attendanceEnabled?: boolean;
  /** Mijoz botidan buyurtma qabul qilinadimi («Murojaatlar» bandi). */
  botOrderingEnabled?: boolean;
  /** Mijoz botida AI javob beradi («AI suhbatlar» bandi; eski serverda yo'q). */
  botAiChatEnabled?: boolean;
  /** Korxonaga Instagram ulangan — «Yozishmalar» menyu bandi. */
  instagramConnected?: boolean;
  /** IP telefoniya yoqilganmi — xodim ichki raqami shu bayroqqa qaraydi. */
  telephonyEnabled?: boolean;
  /** Onlayn to'lov (Click yoki Rahmat) tayyor — QR/havola; aks holda qo‘lda Click. */
  clickOnlineReady?: boolean;
  /** Qaysi tizim — ekrandagi nom va logotip uchun. */
  onlinePayProvider?: 'click' | 'rahmat' | null;
  /** «Yo'l» / «Xaritada ochish» tugmalari qaysi ilovani ochadi. */
  navigationApp?: NavigationApp;
  /** Aksiya SMS'i ochiq (Cleanet ruxsati) — buyurtma formasida rozilik so'raladi. Buyurtma SMS'lari o'chirgichiga bog'liq emas. */
  promoSmsOn?: boolean;
  /** Yorliq va chek tili (korxona bo'yicha bitta). */
  printLocale?: string;
  /** Xizmat hududi (radius + sex nuqtasi); `null` — belgilanmagan. */
  serviceArea?: ActiveServiceArea | null;
  /** Muddat sozlamalari (quritish, eslatmalar va boshqalar). */
  timingRules?: Record<string, number>;
  /** Voz kechish sabablari — faqat `useDeclineReasons` orqali o'qiladi. */
  leadDeclineReasons?: LeadDeclineReasons;
}

export function useCompanyBranding() {
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  const enabled = Boolean(user && user.role !== 'super_admin' && user.companyId);

  const query = useQuery({
    queryKey: ['company-branding', user?.companyId],
    queryFn: () =>
      api.get<CompanyBranding>('/companies/branding').then((r) => {
        // Ma'lumot ekranga chiqishidan OLDIN: birinchi chizilishda ham nom to'g'ri bo'lsin.
        setOnlinePayProvider(r.data.onlinePayProvider);
        return r.data;
      }),
    enabled,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (!query.data) return;

    const currentUser = useAuthStore.getState().user;
    if (!currentUser) return;

    if (
      currentUser.companyName !== query.data.name ||
      currentUser.companyLogoUrl !== query.data.logoUrl
    ) {
      updateUser({
        ...currentUser,
        companyName: query.data.name,
        companyLogoUrl: query.data.logoUrl,
      });
    }
  }, [query.data, updateUser]);

  return query;
}

export interface WaiverSettings {
  /** Izohsiz avtomatik kechish chegarasi (≤ shu summa darhol). */
  autoLimit: number;
}

/**
 * «Yo'l» va «Xaritada ochish» tugmalari qaysi ilovani ochadi (korxona
 * sozlamasi). Yuklanmaguncha va eski serverda — default (Yandex).
 */
export function useNavigationApp(): NavigationApp {
  const { data } = useCompanyBranding();
  return resolveNavigationApp(data?.navigationApp);
}

/**
 * Xizmat hududi — forma nuqta hududdan tashqarida bo'lsa OGOHLANTIRADI
 * (to'smaydi). Belgilanmagan korxonada va eski serverda `null`.
 */
export function useServiceArea(): ActiveServiceArea | null {
  const { data } = useCompanyBranding();
  return data?.serviceArea ?? null;
}

/**
 * Korxonaning kechib yuborish sozlamalarini qaytaradi.
 */
export function useWaiverSettings(): WaiverSettings {
  const { data } = useCompanyBranding();
  const autoLimit = Number(data?.waiverCommentThreshold ?? 5000) || 0;
  return { autoLimit };
}

/**
 * Korxonaning amal huquqlari — menyu va sahifa ruxsatlari uchun.
 * Branding so'rovi bilan bir keshni ulashadi (barcha rollarga ochiq).
 * Yuklanmaguncha `undefined` qaytadi — bu holda faqat korxona rahbari
 * (kengaytirilmagan default) deb hisoblanadi.
 */
export function useCompanyPermissions(): ActionPermissions | undefined {
  const { data } = useCompanyBranding();
  return data?.actionPermissions;
}

export function useCompanyAllowedActions(): AllowedActions | undefined {
  const { data } = useCompanyBranding();
  return data?.allowedActions;
}

/** Joriy foydalanuvchi uchun amal huquqlari — dashboard, badge, forma. */
export function useActionAccess() {
  const role = useAuthStore((s) => s.user?.role) as UserRole | undefined;
  const allowedActions = useCompanyAllowedActions();
  const perms = useCompanyPermissions();

  return useMemo(
    () => ({
      canIntake: canDoAction(role, 'intake_confirm', perms, allowedActions),
      canWarehousePlace: canDoAction(
        role,
        'warehouse_dispatch',
        perms,
        allowedActions,
      ),
      canAccessWarehouse: canAccessWarehouse(role, allowedActions, perms),
      canDispatch: canDoAction(role, 'warehouse_dispatch', perms, allowedActions),
      canReady: canAccessReadyOrders(role),
    }),
    [role, allowedActions, perms],
  );
}

/**
 * «Jismoniy joy» maydonlarining rejimi. Yuklanmaguncha katalog defaulti
 * ishlaydi — ya'ni yangi maydon o'z-o'zidan paydo bo'lib qolmaydi.
 */
export function useCompanyFieldRules(): CompanyFieldRules | undefined {
  const { data } = useCompanyBranding();
  return data?.fieldRules;
}

/**
 * Ichki tartib-qoidalar moduli yoqilganmi.
 *
 * Yuklanmaguncha `true` — bo'lim menyuda darhol ko'rinsin, aks holda
 * sahifa har yangilanishda «sakrab» paydo bo'lardi. Server baribir
 * `enabled: false` qaytarib to'sib qo'yadi.
 */
export function useInternalRulesEnabled(): boolean {
  const { data } = useCompanyBranding();
  return data?.internalRulesEnabled !== false;
}

/**
 * AI yordamchi yoqiqmi (super admin korxonada o'chira oladi). Faqat aniq
 * `false` da yashiriladi: yuklanmaguncha tugma sakrab yo'qolmasin, server
 * baribir `AI_DISABLED` bilan rad etadi.
 */
export function useAiEnabled(): boolean {
  const { data } = useCompanyBranding();
  return data?.aiEnabled !== false;
}

/**
 * Davomat moduli yoqilganmi. Yuklanmaguncha `false` — modul default
 * o'chiq, band faqat aniq yoqilgan korxonada chiqadi.
 */
export function useAttendanceEnabled(): boolean {
  const { data } = useCompanyBranding();
  return data?.attendanceEnabled === true;
}

/**
 * Mijoz botidan buyurtma qabul qilinadimi. Yuklanmaguncha `false` — band
 * faqat aniq yoqilgan korxonada chiqadi.
 */
export function useBotOrderingEnabled(): boolean {
  const { data } = useCompanyBranding();
  return data?.botOrderingEnabled === true;
}

/**
 * «Murojaatlar» menyu bandi — HAR korxonada (2026-11-19): operator
 * qo'ng'iroq natijasi va «keyinroq» qo'ng'iroqlar ham shu navbatda
 * (sotuv qo'ng'iroqlari birlashtirilgan). Ilgari faqat bot yoki telefoniya
 * bo'lganda chiqardi. Yuklanmaguncha `false` — band sakrab chiqmasin.
 */
export function useOrderRequestsEnabled(): boolean {
  const { data } = useCompanyBranding();
  return data != null;
}

/** Mijoz botida AI yoqilganmi — «AI suhbatlar» menyu bandi. */
export function useBotAiChatEnabled(): boolean {
  const { data } = useCompanyBranding();
  return data?.botAiChatEnabled === true;
}

/** Instagram ulanganmi — «Yozishmalar» menyu bandi. */
export function useInstagramConnected(): boolean {
  const { data } = useCompanyBranding();
  return data?.instagramConnected === true;
}

/**
 * IP telefoniya yoqilganmi.
 *
 * Yuklanmaguncha `false` — ichki raqam maydoni o'z-o'zidan paydo bo'lmasin
 * (telefoniya o'chirilgan korxonada soxta sozlama ko'rinmasin).
 */
export function useTelephonyEnabled(): boolean {
  const { data } = useCompanyBranding();
  return data?.telephonyEnabled === true;
}
