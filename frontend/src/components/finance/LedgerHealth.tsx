import { lowerFirst } from '@/modules/text/join-text';
import { useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import { ConfirmDialog, InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';
import { useLedgerRebuild, useLedgerReconcile } from '@/modules/reports';

/**
 * Daftar tekshiruvi (rahbar, «Kassalar» pastida). Matn ATAYLAB tor:
 * solishtiruv daromad, xodimlar qarzi, boshlang'ich qoldiq va kassa
 * farqini tekshiradi — «hammasi to'g'ri» deyish bundan kengroq va'da
 * bo'lardi. Farq bo'lsa qaysi hisobda ekani ko'rsatiladi.
 *
 * «Qayta hisoblash» manbasiga mos kelmagan yozuvlarni qayta yozadi, shuning
 * uchun TASDIQ bilan: ilgari u bitta bosishda ishlardi.
 */
export function LedgerHealth() {
  const { t } = useTranslation();
  const { data: reconcile } = useLedgerReconcile();
  const rebuild = useLedgerRebuild();
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Hammasi mos bo'lsa HECH NARSA chizilmaydi: «Qayta hisoblash» kundalik
  // amal emas va sahifa oxirida doim turgan texnik qator chalg'itardi.
  if (!reconcile || reconcile.ok) return null;
  const drift = reconcile.checks.filter((c) => Math.abs(Number(c.diff)) >= 0.01);

  return (
    <div className="space-y-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span
          className={cn(
            'inline-flex items-center gap-1.5 text-xs font-medium',
            reconcile.ok
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-red-600 dark:text-red-400',
          )}
        >
          {reconcile.ok ? <CheckCircle2 className="size-3.5" /> : <AlertTriangle className="size-3.5" />}
          {reconcile.ok ? t('cashboxes.health.ok') : t('cashboxes.health.drift')}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={() => setConfirmOpen(true)}
          disabled={rebuild.isPending}
        >
          <RefreshCw className={cn('size-3.5', rebuild.isPending && 'animate-spin')} />
          {t('cashboxes.health.rebuild')}
        </Button>
      </div>

      {drift.length ? (
        <InfoCallout tone="warning" title={t('cashboxes.health.driftHint')}>
          <ul className="mt-1 space-y-0.5">
            {drift.map((c) => (
              <li key={c.label} className="tabular-nums">
                {`${c.label} — ${t('cashboxes.health.colLedger')}: ${formatMoney(Number(c.ledger))}, ${lowerFirst(t('cashboxes.health.colSource'))}: ${formatMoney(Number(c.legacy))}`}
              </li>
            ))}
          </ul>
        </InfoCallout>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('cashboxes.health.confirmTitle')}
        description={t('cashboxes.health.confirmDesc')}
        confirmLabel={t('cashboxes.health.rebuild')}
        confirmVariant="default"
        isLoading={rebuild.isPending}
        onConfirm={() => rebuild.mutate(undefined, { onSuccess: () => setConfirmOpen(false) })}
      />
    </div>
  );
}
