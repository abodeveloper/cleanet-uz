import { useState } from 'react';
import { Timer } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMinuteNow } from '@/hooks/useMinuteNow';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { formatShortId, useSetDryingTime } from '@/modules/orders';
import { dryingTimeOptions, DRYING_MINUTES_MAX } from './drying-state';
import { RowEditButton } from './RowEditButton';

/**
 * Qancha quriydi — tayyor vaqtlar, kamdan-kami «Boshqa» da soat va daqiqa bilan.
 * `value` — daqiqa; `0` — «Boshqa» ochilgan, hali yozilmagan.
 */
export function DryingTimePicker({
  value,
  usual,
  options,
  plus,
  onChange,
}: {
  value: number;
  /** Turning odatdagi vaqti — tugmasida «odatda» deb yoziladi. */
  usual?: number | null;
  options: number[];
  /** «+1 soat»: hozirdan qo'shiladigan vaqt. */
  plus?: boolean;
  onChange: (minutes: number) => void;
}) {
  const { t } = useTranslation();
  const [other, setOther] = useState(value > 0 && !options.includes(value));
  const chip = (on: boolean) =>
    cn(
      'rounded-lg border px-2.5 py-1.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50',
      on ? 'border-primary bg-primary/10 font-semibold text-primary' : 'border-border bg-card hover:bg-muted/60',
    );
  const part = (label: string, current: number, max: number, set: (n: number) => void) => (
    <label className="flex items-center gap-2 text-sm">
      <Input
        type="number"
        inputMode="numeric"
        min={0}
        max={max}
        placeholder="0"
        className="w-16 bg-card text-center"
        value={current || ''}
        onChange={(e) => set(Math.min(max, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
      />
      {label}
    </label>
  );
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('tasks.drying.timeLabel')}>
        {options.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={!other && value === m}
            className={chip(!other && value === m)}
            onClick={() => {
              setOther(false);
              onChange(m);
            }}
          >
            {plus ? '+' : ''}
            {formatDurationMinutes(m, t)}
            {usual === m ? <span className="font-normal text-muted-foreground"> ({t('tasks.drying.usualMark')})</span> : null}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={other}
          className={chip(other)}
          onClick={() => {
            setOther(true);
            onChange(0);
          }}
        >
          {t('tasks.drying.otherTime')}
        </button>
      </div>
      {other ? (
        <div className="flex flex-wrap items-center gap-3">
          {part(t('servicesPage.category.dryHours'), hours, 71, (h) => onChange(Math.min(DRYING_MINUTES_MAX, h * 60 + minutes)))}
          {part(t('servicesPage.category.dryMinutes'), minutes, 59, (m) => onChange(hours * 60 + m))}
        </div>
      ) : null}
    </div>
  );
}

/** «Bugun 16:40 da qurigan bo'lishi mumkin» — xodimga davomiylikdan ko'ra soat tushunarliroq. */
function useReadyAtText() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  return (at: number) => t('tasks.drying.readyAt', { time: formatDateTime(new Date(at).toISOString()) });
}

/**
 * «Yuvish tugadimi?» oynasidagi ho'l buyum: vaqt turnikidan olinadi, faqat
 * so'ralsa o'zgartiriladi (egasi, 2026-12-22: «doim ochiq turishi kerak emas»).
 */
export function WetTimeFooter({
  minutes,
  usual,
  onChange,
}: {
  /** `null` — odatdagi vaqt bilan. */
  minutes: number | null;
  usual?: number | null;
  onChange: (minutes: number | null) => void;
}) {
  const { t } = useTranslation();
  const readyAt = useReadyAtText();
  const now = useMinuteNow();
  if (minutes === null) {
    return (
      <Button
        type="button"
        variant="link"
        size="sm"
        // `ml-8` — tanlov belgisi ostida emas, matn chizig'ida.
        className="ml-8 h-auto px-0 py-0.5 text-xs"
        onClick={() => onChange(usual || 0)}
      >
        <Timer className="size-3.5" />
        {t(usual ? 'tasks.drying.changeTime' : 'tasks.drying.setTime')}
      </Button>
    );
  }
  return (
    <div className="space-y-2">
      <DryingTimePicker value={minutes} usual={usual} options={dryingTimeOptions(usual)} onChange={onChange} />
      <p className="text-xs text-muted-foreground">
        {minutes ? `${readyAt(now + minutes * 60_000)}. ` : ''}
        {t('tasks.drying.onlyThis')}
      </p>
    </div>
  );
}

export type DryingTimeItem = {
  id: string;
  shortId: string;
  serviceName: string;
  washedAt?: string | null;
  dryReadyAt?: string | null;
};

const MORE_OPTIONS = [30, 60, 120, 180];

/**
 * Yuvilgan buyum yana qancha quriydi — hozirdan. Vaqti to'lgan, lekin hali ho'l
 * buyum navbatdan «Qurimoqda» ga qaytadi, eslatma qayta keladi.
 */
export function DryingTimeButton({ item, variant = 'outline' }: { item: DryingTimeItem; variant?: 'outline' | 'link' }) {
  const { t } = useTranslation();
  const readyAt = useReadyAtText();
  const now = useMinuteNow();
  const [minutes, setMinutes] = useState<number | null>(null);
  const save = useSetDryingTime();
  const label = item.dryReadyAt ? 'tasks.drying.changeTime' : 'tasks.drying.setTime';
  return (
    <>
      {variant === 'link' ? (
        <Button type="button" variant="link" size="sm" className="h-auto px-0 py-0.5 text-xs" onClick={() => setMinutes(60)}>
          <Timer className="size-3.5" />
          {t(label)}
        </Button>
      ) : (
        <RowEditButton label={t(label)} onClick={() => setMinutes(60)} />
      )}
      <ConfirmDialog
        open={minutes !== null}
        onOpenChange={(open) => !open && setMinutes(null)}
        title={t('tasks.drying.moreTitle')}
        description={`${item.serviceName}, ${formatShortId(item.shortId)}`}
        onConfirm={() => {
          if (minutes) save.mutate({ itemId: item.id, minutes }, { onSuccess: () => setMinutes(null) });
        }}
        isLoading={save.isPending}
        confirmDisabled={!minutes}
        confirmLabel={t('common.actions.save')}
        confirmVariant="default"
      >
        {minutes !== null ? (
          <>
            <DryingTimePicker plus value={minutes} options={MORE_OPTIONS} onChange={setMinutes} />
            <p className="text-xs text-muted-foreground">
              {minutes ? `${readyAt(now + minutes * 60_000)}. ` : ''}
              {t('tasks.drying.backToDrying')}
            </p>
          </>
        ) : null}
      </ConfirmDialog>
    </>
  );
}
