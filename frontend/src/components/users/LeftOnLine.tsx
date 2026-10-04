import { LogOut } from 'lucide-react';
import { useTranslation } from '@/i18n';

/**
 * «Ishdan ketgan: 24 sentabr 2026» — ism ostidagi so'nik qator.
 *
 * Belgi (pill) emas, QATOR: tor jadval ustunida sanali belgi bir necha
 * qatorga bo'linib ketardi. Ko'rinish «kechikkan to'lov» qatori bilan
 * bir xil (`PaydayPage`).
 */
export function LeftOnLine({ date }: { date: string }) {
  const { t } = useTranslation();
  return (
    <p className="mt-1 flex items-center gap-1 whitespace-nowrap text-xs font-normal text-muted-foreground">
      <LogOut className="size-3 shrink-0" />
      {t('users.employment.leftOn', { date })}
    </p>
  );
}
