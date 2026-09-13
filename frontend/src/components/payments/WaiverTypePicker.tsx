import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useWaiverSettings } from '@/modules/companies';
import { orderWaiveNeedsManualType } from '@/modules/payments/utils/waive-type-required';
import {
  WAIVER_TYPE_MANUAL_IDS,
  type ManualWaiverTypeId,
  WAIVER_TYPE_META,
  type WaiverTypeId,
} from '@/lib/waiver-types';

export function WaiverTypePicker({
  waiveAmount,
  waiveType,
  onWaiveTypeChange,
  waiveReason,
  onWaiveReasonChange,
  disabled,
  reasonMode = 'debt',
  typeError,
  reasonError,
}: {
  waiveAmount: number;
  waiveType: WaiverTypeId | '';
  onWaiveTypeChange: (value: ManualWaiverTypeId) => void;
  waiveReason: string;
  onWaiveReasonChange: (value: string) => void;
  disabled?: boolean;
  /** Qarz yopishda limitdan katta summa uchun ham izoh; buyurtmada faqat «Boshqa». */
  reasonMode?: 'debt' | 'order';
  /** Faqat yuborish urinilgandan keyin uzatiladi — kartalar qizil bo'lmaydi. */
  typeError?: string;
  reasonError?: string;
}) {
  const { t } = useTranslation();
  const { autoLimit } = useWaiverSettings();

  if (waiveAmount <= 0.01) return null;
  /*
   * Buyurtma to‘lovida limit ichida tur so‘ralmaydi — backend `threshold`
   * qo‘yadi. Qarz yopishda (`debt`) tur har doim kerak.
   */
  if (
    reasonMode === 'order' &&
    !orderWaiveNeedsManualType(waiveAmount, autoLimit)
  ) {
    return null;
  }

  const showReason =
    waiveType === 'other' ||
    (reasonMode === 'debt' &&
      Boolean(waiveType) &&
      waiveAmount > autoLimit + 0.01);

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">
          {t('customers.debt.waiveType')}
          <span className="text-destructive"> *</span>
        </label>
        <div className="flex flex-col gap-2">
          {WAIVER_TYPE_MANUAL_IDS.map((id) => {
            const Icon = WAIVER_TYPE_META[id].icon;
            const active = waiveType === id;
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                onClick={() => onWaiveTypeChange(id)}
                className={cn(
                  'flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all disabled:opacity-50',
                  active
                    ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/20'
                    : 'border-border/60 bg-background hover:border-muted-foreground/30 hover:bg-muted/30',
                )}
              >
                <span
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-lg',
                    active
                      ? 'bg-primary/10 text-primary'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  <Icon className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium leading-snug">
                    {t(`waiver.types.${id}`)}
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
                    {t(`waiver.typeHints.${id}`)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        {typeError ? (
          <p className="text-xs text-destructive">{typeError}</p>
        ) : null}
      </div>

      {showReason ? (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">
            {t('waiver.reasonLabel')}
            <span className="text-destructive"> *</span>
          </label>
          <textarea
            rows={2}
            value={waiveReason}
            disabled={disabled}
            onChange={(e) => onWaiveReasonChange(e.target.value)}
            placeholder={t('waiver.reasonPlaceholder')}
            className={cn(
              'w-full rounded-md border bg-background px-3 py-2 text-sm disabled:opacity-50',
              reasonError
                ? 'border-destructive ring-1 ring-destructive/30'
                : 'border-input',
            )}
          />
          {reasonError ? (
            <p className="text-xs text-destructive">{reasonError}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
