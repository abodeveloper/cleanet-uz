import {
  CalendarClock,
  CalendarDays,
  Check,
  Sunrise,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useEffect } from 'react';
import { DateField } from '@/components/ui/date-field';
import { Card, CardContent } from '@/components/ui/card';
import { useInDialog } from '@/components/ui/dialog';
import { SectionHeader, InfoCallout } from '@/components/common';
import { useFormatDate, useTranslation } from '@/i18n';
import type { RateEffectiveMode, RateEffectiveState } from '@/modules/payroll';
import { addDaysIso, todayIso } from '@/modules/payroll/open-period';
import { cn } from '@/lib/utils';

type CopyKey =
  | 'label'
  | 'now'
  | 'nowShort'
  | 'nowHint'
  | 'subtitle'
  | 'reductionHint'
  | 'nowBlocked'
  | 'reductionBlocked'
  | 'tomorrowHint'
  | 'dateHint';

const MODE_ICON: Record<RateEffectiveMode, LucideIcon> = {
  now: Zap,
  tomorrow: Sunrise,
  date: CalendarDays,
};

/**
 * «Yangi ish tarifi QACHONDAN amal qiladi?» — uchala tahrir joyida BIR XIL
 * (ish haqi sozlamasi, xizmat tahriri, xodim tarifi oynasi).
 *
 * Tarif ish tugagan paytda yoziladi, shuning uchun bu tanlov aynan qaysi
 * ish yangi narxda hisoblanishini hal qiladi. Odatiy — ertadan: bugungi
 * kun ikki narxga bo'linmaydi.
 *
 * PASAYTIRISHDA «Hozirdan» O'CHIQ (`correctable` bo'lmasa) — server uni
 * faqat bugun kiritilgan tarifni tuzatishda qabul qiladi. Ilgari variant
 * ochiq turar, tanlansa sariq ogohlantirish chiqar, saqlashda esa server
 * rad etardi: odam tanlab bo'lmaydigan narsani tanlab, xato oynasiga
 * tushardi. `correctable` — serverning o'z javobi (`useRateCorrectable`).
 *
 * Ko'rinish JOYLASHUVIGA qarab (`useInDialog`): sahifada — alohida OQ
 * karta (so'nik fon ustida so'nik blok formaning bir qismi emasdek
 * ko'rinardi); dialogda esa atrofidagi panellar kabi so'nik ramka — oq
 * dialog ichidagi oq, soyali karta qolgan bloklardan ajralib, rangi
 * boshqa bo'lib turardi.
 */
export function RateEffectivePicker({
  value,
  onChange,
  reduction = false,
  correctable = false,
  copy,
  className,
}: {
  value: RateEffectiveState;
  onChange: (next: RateEffectiveState) => void;
  /** Formadagi o'zgarish xodim puliga salbiy ta'sir qiladi. */
  reduction?: boolean;
  /**
   * Pasaytirishni bugundan qilish mumkin — bugun kiritilgan tarif
   * tuzatilmoqda. Serverdan (`useRateCorrectable`); bilinmasa `false`.
   */
  correctable?: boolean;
  /**
   * Matnni almashtirish (i18n kalitlari). Rag'bat qoidasida «Hozirdan»
   * emas «Bugundan» — kun bir butun hisoblanadi.
   */
  copy?: Partial<Record<CopyKey, string>>;
  className?: string;
}) {
  const { t } = useTranslation();
  const inDialog = useInDialog();
  const k = (key: CopyKey) => copy?.[key] ?? `rateChange.effective.${key}`;
  const { formatDateAbsolute } = useFormatDate();
  const tomorrow = addDaysIso(todayIso(), 1);
  const nowBlocked = reduction && !correctable;

  // Tanlangan «Hozirdan» taqiqlangan bo'lib qolsa (forma pasaytirishga
  // aylandi) — odatiy «Ertadan» ga qaytadi, aks holda saqlash yiqilardi.
  useEffect(() => {
    if (nowBlocked && value.mode === 'now') {
      onChange({ ...value, mode: 'tomorrow' });
    }
  }, [nowBlocked, value, onChange]);

  const sub: Record<RateEffectiveMode, string> = {
    now: nowBlocked ? t(k('nowBlocked')) : t(k('nowShort')),
    tomorrow: formatDateAbsolute(tomorrow),
    date:
      value.mode === 'date' && value.date
        ? formatDateAbsolute(value.date)
        : t('rateChange.effective.datePick'),
  };

  const hint =
    value.mode === 'now'
      ? t(k('nowHint'))
      : value.mode === 'tomorrow'
        ? t(k('tomorrowHint'), {
            date: formatDateAbsolute(tomorrow),
          })
        : value.date
          ? t(k('dateHint'), {
              date: formatDateAbsolute(value.date),
            })
          : t('rateChange.effective.datePick');

  return (
    // `@container`: tanlov sahifada ham, tor dialogda ham chiziladi —
    // ustunlar EKRAN emas, kartaning o'z kengligiga qarab ochiladi.
    <Card
      className={cn(
        '@container',
        inDialog &&
          'overflow-hidden rounded-xl border border-border/60 bg-muted/20 shadow-none dark:border-white/10',
        className,
      )}
    >
      {inDialog ? (
        <div className="flex items-start gap-2.5 border-b border-border/50 px-4 py-3.5 dark:border-white/10">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <CalendarClock className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium">{t(copy?.label ?? 'rateChange.effective.label')}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              {t(k('subtitle'))}
            </p>
          </div>
        </div>
      ) : (
        <SectionHeader
          icon={CalendarClock}
          title={t(copy?.label ?? 'rateChange.effective.label')}
          description={t(k('subtitle'))}
        />
      )}
      <CardContent className={cn('space-y-3', inDialog && 'px-4 py-3.5')}>
        {/* Dialogda — USTMA-UST: tor oynada uch karta yonma-yon sig'mas,
            izoh («28 sent…») kesilib qolardi. Izoh kerak — uni olib
            tashlash emas, joy berish. */}
        <div
          role="radiogroup"
          className={cn('grid gap-2', !inDialog && '@lg:grid-cols-3')}
        >
          {(['now', 'tomorrow', 'date'] as const).map((mode) => {
            const Icon = MODE_ICON[mode];
            const active = value.mode === mode;
            return (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={mode === 'now' && nowBlocked}
                onClick={() =>
                  onChange({
                    mode,
                    date: value.date || addDaysIso(tomorrow, 1),
                  })
                }
                className={cn(
                  'relative flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors',
                  'disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:bg-transparent',
                  active
                    ? 'border-primary/50 bg-primary/10 ring-1 ring-primary/30'
                    : cn(
                        'border-border/60 hover:border-border hover:bg-muted/40 dark:border-white/10 dark:bg-white/2',
                        // Dialog panelida fon so'nik — tugma oq bo'lib ajraladi.
                        inDialog ? 'bg-card' : 'bg-background',
                      ),
                )}
              >
                <span
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  <Icon className="size-4" strokeWidth={1.9} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-tight">
                    {mode === 'now' ? t(k('now')) : t(`rateChange.effective.${mode}`)}
                  </span>
                  <span className={cn('mt-0.5 block text-xs text-muted-foreground', !inDialog && 'truncate')}>
                    {sub[mode]}
                  </span>
                </span>
                {active ? (
                  <Check className="size-4 shrink-0 text-primary" strokeWidth={2.25} />
                ) : null}
              </button>
            );
          })}
        </div>

        {value.mode === 'date' ? (
          <DateField
            min={tomorrow}
            value={value.date}
            required
            onChange={(next) => onChange({ mode: 'date', date: next })}
            className="@lg:max-w-xs"
          />
        ) : null}

        {nowBlocked ? (
          <InfoCallout tone="warning">{t(k('reductionBlocked'))}</InfoCallout>
        ) : reduction && value.mode === 'now' ? (
          <InfoCallout tone="warning">{t(k('reductionHint'))}</InfoCallout>
        ) : (
          <InfoCallout tone="primary">{hint}</InfoCallout>
        )}
      </CardContent>
    </Card>
  );
}
