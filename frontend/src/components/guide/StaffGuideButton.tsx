import type { ReactNode } from 'react';
import { StatusGlossaryDialog, type StatusGlossaryVariant } from '@/components/orders/StatusGlossaryDialog';
import {
  guideForRoutes,
  STAFF_GUIDES,
  type CashierGuideId,
  type ManagerGuideId,
  type OperatorGuideId,
  type OwnerGuideId,
} from '@/modules/guide';
import { canAccessRoute } from '@/lib/role-access';
import { useCompanyAllowedActions, useCompanyPermissions } from '@/modules/companies';
import { useAuthStore } from '@/stores/auth-store';
import { GuideButton } from './GuideButton';
import { MoneyFlow } from './MoneyFlow';

/** Ofis lavozimlari shu sahifada qaysi holatda. `null` — yo'riqnoma bor, hozirgi holat noma'lum. */
export interface StaffGuideNow {
  operator?: OperatorGuideId | null;
  cashier?: CashierGuideId | null;
  manager?: ManagerGuideId | null;
  owner?: OwnerGuideId | null;
}

const GUIDE_OF_ROLE: Record<string, keyof StaffGuideNow | undefined> = {
  operator: 'operator',
  cashier: 'cashier',
  manager: 'manager',
  company_admin: 'owner',
};

/** Bosh sahifaning yashil kartasida: salom yonidagi kichik oq «?». */
const HERO_LOOK = '-my-1 size-6 text-white/80 hover:bg-white/15 hover:text-white';

/**
 * Ofis lavozimi yo'riqnomasi. Kimga chiqishini `now` aytadi: unda yo'q lavozimda
 * `fallback` — sahifaning avvalgi yordami. Pul sahifalarida (`money`) ostida «Pul
 * yo'li» chizmasi: alohida pul yo'riqnomasi 2027-01-02 da shu yerga qo'shildi.
 */
export function StaffGuideButton({
  now,
  compact,
  hero = false,
  money = false,
  glossary,
  fallback = null,
}: {
  now: StaffGuideNow;
  compact?: boolean;
  hero?: boolean;
  money?: boolean;
  glossary?: StatusGlossaryVariant;
  fallback?: ReactNode;
}) {
  const role = useAuthStore((s) => s.user?.role);
  const perms = useCompanyPermissions();
  const allowed = useCompanyAllowedActions();
  const name = role ? GUIDE_OF_ROLE[role] : undefined;
  const at = name ? now[name] : undefined;
  if (!name || at === undefined) return fallback;
  return (
    <GuideButton
      {...STAFF_GUIDES[name]}
      scenarios={guideForRoutes(STAFF_GUIDES[name].scenarios, (path) => canAccessRoute(role, path, perms, allowed))}
      now={at}
      compact={compact || hero}
      className={hero ? HERO_LOOK : undefined}
      extra={
        <>
          {money ? <MoneyFlow /> : null}
          {glossary ? <StatusGlossaryDialog variant={glossary} className="w-full" /> : null}
        </>
      }
    />
  );
}
