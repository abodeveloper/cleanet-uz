import type { ReactNode } from 'react';
import { StatusGlossaryDialog, type StatusGlossaryVariant } from '@/components/orders/StatusGlossaryDialog';
import { canAccessDispatch, canAccessIntake, isWorkshopWorker } from '@/lib/role-access';
import { useCompanyAllowedActions, useCompanyPermissions } from '@/modules/companies';
import { guideForNeeds, STAFF_GUIDES, type GuideNeed, type WorkerGuideId } from '@/modules/guide';
import { useMyWorkshopLines } from '@/modules/item-works';
import { useAuthStore } from '@/stores/auth-store';
import { GuideButton } from './GuideButton';

/**
 * Tsex xodimi yo'riqnomasi: faqat o'z ishi va ruxsati bor sahifa holatlari.
 * Boshqa lavozimda `fallback` — sahifaning avvalgi yordami. Ikkita «?» yonma-yon
 * turmaydi: holatlar lug'ati (`glossary`) xodimda yo'riqnoma ichidan ochiladi.
 */
export function WorkerGuideButton({
  now,
  compact,
  glossary,
  fallback = null,
}: {
  now: WorkerGuideId | null;
  compact?: boolean;
  glossary?: StatusGlossaryVariant;
  fallback?: ReactNode;
}) {
  const role = useAuthStore((s) => s.user?.role);
  const perms = useCompanyPermissions();
  const allowed = useCompanyAllowedActions();
  const worker = isWorkshopWorker(role);
  const lines = useMyWorkshopLines(worker).data;
  if (!worker) return fallback;
  const can = new Set<GuideNeed>(lines?.flatMap((l) => l.steps.map((s) => s.kind)));
  if (canAccessIntake(role, perms, allowed)) can.add('intake');
  if (canAccessDispatch(role, perms, allowed)) can.add('dispatch');
  return (
    <GuideButton
      {...STAFF_GUIDES.worker}
      scenarios={guideForNeeds(STAFF_GUIDES.worker.scenarios, can)}
      now={now}
      compact={compact}
      extra={glossary ? <StatusGlossaryDialog variant={glossary} className="w-full" /> : null}
    />
  );
}
