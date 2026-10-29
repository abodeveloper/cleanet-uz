import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarCheck2,
  CalendarDays,
  Clock,
  Hourglass,
  SunMedium,
  type LucideIcon,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n/useTranslation';
import { cn } from '@/lib/utils';
import {
  RANGE_PRESETS,
  TIME_WINDOW_KINDS,
  addDaysKey,
  businessDayKey,
  dayLabel,
  defaultTimeWindowDraft,
  describeTimeWindow,
  draftAsWire,
  presetForDay,
  timeSlotOptions,
  timeWindowDraftError,
  weekdayLabel,
  type TimeWindowDraft,
  type TimeWindowKind,
} from '@/modules/orders/utils/time-window';

type TimeWindowFieldProps = {
  value: TimeWindowDraft | null;
  onChange: (value: TimeWindowDraft | null) => void;
  /** Maydon nomi — «Olib kelish vaqti», «Yetkazish vaqti». */
  label?: string;
  /** `false` — vaqt majburiy, «kelishilmagan» holati yo'q. */
  optional?: boolean;
  disabled?: boolean;
  className?: string;
};

const KIND_ICON: Record<TimeWindowKind, LucideIcon> = {
  day: SunMedium,
  range: ArrowLeftRight,
  until: Hourglass,
  exact: Clock,
};

/**
 * Kelishilgan vaqt — mijoz AYTGANIDEK: kun davomida, oraliq, «… gacha»
 * yoki aniq soat (`modules/orders/utils/time-window.ts`).
 *
 * Tartib operator savollari bo'yicha: QAYSI KUN → mijoz NIMA DEDI → soat.
 * Pastda «Mijozga aytiladi» qatori — operator mijozga aynan nima
 * deyilishini va kechikish qachondan sanalishini ko'rib turadi.
 *
 * Tanlangan variant — to'liq bo'yalgan blok EMAS (keng joyda og'ir va bo'sh
 * ko'rinardi): oq karta, rangli hoshiya va rangli ikonka o'rami.
 */
export function TimeWindowField({
  value,
  onChange,
  label,
  optional = true,
  disabled,
  className,
}: TimeWindowFieldProps) {
  const { t } = useTranslation();
  const now = useMemo(() => new Date(), []);
  const today = businessDayKey(now);
  const quickDays = [today, addDaysKey(today, 1), addDaysKey(today, 2)];
  const [pickingDate, setPickingDate] = useState(
    () => !!value && !quickDays.includes(value.date),
  );

  // O'chirilib qayta yoqilsa — oxirgi tanlov qaytadi (qayta kiritish shart emas).
  const [lastDraft, setLastDraft] = useState<TimeWindowDraft | null>(value);
  const toggle = (on: boolean) => {
    if (on) {
      onChange(lastDraft ?? defaultTimeWindowDraft(now));
    } else {
      setLastDraft(value);
      onChange(null);
    }
  };

  /*
   * Sarlavha qatori: nom va (ixtiyoriy maydonda) «Vaqt kelishildi»
   * o'chirgichi. Ilgari «Vaqtni olib tashlash» havolasi va alohida
   * punktir quti bor edi — ikki xil boshqaruv bitta savolga javob berardi.
   */
  const header = (
    <div className="mb-1.5 flex min-h-6 items-center justify-between gap-3">
      {label ? <FieldLabel className="mb-0">{label}</FieldLabel> : <span />}
      {optional ? (
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          {t('timeWindow.toggle')}
          <Switch
            checked={!!value}
            onCheckedChange={toggle}
            disabled={disabled}
            aria-label={t('timeWindow.toggle')}
          />
        </label>
      ) : null}
    </div>
  );

  if (!value) {
    return (
      <div className={className}>
        {header}
        <p className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2.5 text-sm text-muted-foreground dark:bg-white/5">
          <CalendarDays className="size-4 shrink-0" />
          {t('timeWindow.notAgreed')}
        </p>
      </div>
    );
  }

  const set = (patch: Partial<TimeWindowDraft>) => onChange({ ...value, ...patch });
  const error = timeWindowDraftError(value, now);
  const wire = draftAsWire(value);

  return (
    <div className={className}>
      {header}

      <div className="@container space-y-4 rounded-xl border border-border bg-card p-3.5 dark:border-white/15">
        {/* 1. Qaysi kun */}
        <Step number={1} title={t('timeWindow.dateLabel')}>
          {/* Bitta qatorda to'rtta teng katak — tor oynada «Boshqa sana»
              ikkinchi qatorga yolg'iz tushmasin. */}
          <div className="grid grid-cols-4 gap-2 @[34rem]:flex @[34rem]:flex-wrap">
            {quickDays.map((day, i) => (
              <DayChip
                key={day}
                selected={!pickingDate && value.date === day}
                disabled={disabled}
                caption={weekdayLabel(t, day)}
                onClick={() => {
                  setPickingDate(false);
                  set({ date: day });
                }}
              >
                {i < 2 ? (
                  dayLabel(t, day, now)
                ) : (
                  <>
                    <span className="@[34rem]:hidden">{`${day.slice(8)}.${day.slice(5, 7)}`}</span>
                    <span className="hidden @[34rem]:inline">{dayLabel(t, day, now)}</span>
                  </>
                )}
              </DayChip>
            ))}
            {pickingDate ? (
              <div className="col-span-4 flex items-center rounded-lg border border-primary bg-primary/5 px-1.5 @[34rem]:col-span-1 dark:bg-primary/15">
                <CalendarDays className="ml-1 size-4 text-primary" />
                <Input
                  type="date"
                  value={value.date}
                  min={today}
                  disabled={disabled}
                  onChange={(e) => set({ date: e.target.value })}
                  className="h-9 w-auto border-0 bg-transparent text-sm shadow-none focus-visible:ring-0"
                  aria-label={t('timeWindow.otherDate')}
                />
              </div>
            ) : (
              <DayChip
                selected={false}
                disabled={disabled}
                caption={<CalendarDays className="hidden size-3.5 @[22rem]:block" />}
                onClick={() => setPickingDate(true)}
                ariaLabel={t('timeWindow.otherDate')}
              >
                {/* Eng tor joyda faqat kalendar ikonkasi — so'z sig'masdi. */}
                <CalendarDays className="size-5 @[22rem]:hidden" />
                <span className="hidden @[22rem]:inline @[34rem]:hidden">
                  {t('timeWindow.otherDateShort')}
                </span>
                <span className="hidden @[34rem]:inline">{t('timeWindow.otherDate')}</span>
              </DayChip>
            )}
          </div>
        </Step>

        {/* 2. Mijoz nima dedi */}
        <Step number={2} title={t('timeWindow.stepKind')}>
          <div
            role="radiogroup"
            aria-label={t('timeWindow.label')}
            className="grid grid-cols-2 gap-2 @[34rem]:grid-cols-4"
          >
            {TIME_WINDOW_KINDS.map((kind) => {
              const selected = value.kind === kind;
              const Icon = KIND_ICON[kind];
              return (
                <button
                  key={kind}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={disabled}
                  // Kiritilgan soatlar saqlanadi: «oraliq» → «… gacha» da
                  // oxiri, «aniq» → «oraliq» da boshi qoladi.
                  onClick={() => {
                    if (!selected) set({ kind });
                  }}
                  className={cn(
                    // Tor joyda (telefon brauzeri) ikonka tepada — yonma-yon
                    // turganda nom kesilardi («Kun davo…»).
                    'flex flex-col items-start gap-2 rounded-xl border p-2.5 text-left transition-all @[20rem]:flex-row @[20rem]:items-center @[20rem]:gap-2.5',
                    selected
                      ? 'border-primary bg-primary/5 shadow-sm ring-1 ring-primary/20 dark:bg-primary/10'
                      : 'border-border hover:border-foreground/20 hover:bg-muted/40 dark:border-white/15 dark:hover:bg-white/5',
                  )}
                >
                  <IconTile icon={Icon} active={selected} />
                  <span className="min-w-0 max-w-full">
                    <span
                      className={cn(
                        'block truncate text-sm font-medium',
                        selected && 'text-primary',
                      )}
                    >
                      {t(`timeWindow.kinds.${kind}`)}
                    </span>
                    <span className="block text-xs text-muted-foreground @[20rem]:truncate">
                      {t(`timeWindow.kindShort.${kind}`)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </Step>

        {/* 3. Soat — faqat kerak bo'lganda */}
        {value.kind !== 'day' ? (
          <Step number={3} title={t('timeWindow.at')}>
            {value.kind === 'range' ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 @[20rem]:flex">
                  <TimeSelect
                    ariaLabel={t('timeWindow.from')}
                    value={value.from}
                    disabled={disabled}
                    options={timeSlotOptions(value.date, 'start', { now, current: value.from })}
                    onChange={(from) => set({ from })}
                  />
                  <span className="text-muted-foreground">—</span>
                  <TimeSelect
                    ariaLabel={t('timeWindow.to')}
                    value={value.to}
                    disabled={disabled}
                    options={timeSlotOptions(value.date, 'end', {
                      now,
                      after: value.from || undefined,
                      current: value.to,
                    })}
                    onChange={(to) => set({ to })}
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5 @[34rem]:flex @[34rem]:flex-wrap">
                  {RANGE_PRESETS.map((p) => {
                    // Bugun — o'tib ketgan qism kesiladi, butunlay o'tgani o'chiq.
                    const fit = presetForDay(p, value.date, now);
                    const active = !!fit && value.from === fit.from && value.to === fit.to;
                    return (
                      <button
                        key={p.key}
                        type="button"
                        disabled={disabled || !fit}
                        onClick={() => fit && set(fit)}
                        className={cn(
                          'flex flex-col items-center rounded-lg border px-1.5 py-1 text-xs transition-colors @[34rem]:flex-row @[34rem]:gap-1 @[34rem]:rounded-full @[34rem]:px-2.5',
                          active
                            ? 'border-primary/40 bg-primary/10 font-medium text-primary'
                            : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent dark:border-white/15',
                        )}
                      >
                        <span className="max-w-full truncate text-[11px] @[22rem]:text-xs">
                          {t(`timeWindow.presets.${p.key}`)}
                        </span>
                        <span className="tabular-nums opacity-70">
                          {p.from.slice(0, 2)}–{p.to.slice(0, 2)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {value.kind === 'until' ? (
              <div className="flex items-center gap-2">
                <TimeSelect
                  ariaLabel={t('timeWindow.to')}
                  value={value.to}
                  disabled={disabled}
                  options={timeSlotOptions(value.date, 'end', { now, current: value.to })}
                  onChange={(to) => set({ to })}
                />
                {t('timeWindow.untilSuffix') ? (
                  <span className="text-sm text-muted-foreground">
                    {t('timeWindow.untilSuffix')}
                  </span>
                ) : null}
              </div>
            ) : null}

            {value.kind === 'exact' ? (
              <TimeSelect
                ariaLabel={t('timeWindow.at')}
                value={value.from}
                disabled={disabled}
                options={timeSlotOptions(value.date, 'start', { now, current: value.from })}
                onChange={(from) => set({ from })}
              />
            ) : null}
          </Step>
        ) : null}

        {/* 4. Natija — mijozga nima deyiladi va kechikish qachondan */}
        {error ? (
          <p className="rounded-lg bg-destructive/5 px-3 py-2 text-xs text-destructive">
            {t(error)}
          </p>
        ) : wire ? (
          <p className="flex items-center gap-2.5 rounded-lg bg-muted/50 px-3 py-2.5 text-sm dark:bg-white/5">
            <CalendarCheck2 className="size-4 shrink-0 text-primary" />
            <span>
              <span className="text-muted-foreground">{t('timeWindow.summary')}: </span>
              <span className="font-semibold">{describeTimeWindow(t, wire, now)}</span>
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

function FieldLabel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <label className={cn('mb-1.5 block text-sm font-medium', className)}>{children}</label>;
}

/** Bosqich sarlavhasi — kichik raqamli doira + nom (forma o'qilishi uchun). */
function Step({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <span className="inline-flex size-4 items-center justify-center rounded-full bg-muted text-[10px] font-semibold tabular-nums text-foreground/70 dark:bg-white/10">
          {number}
        </span>
        {title}
      </p>
      {children}
    </div>
  );
}

function IconTile({ icon: Icon, active }: { icon: LucideIcon; active?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors',
        active
          ? 'bg-primary text-primary-foreground'
          : 'bg-muted text-muted-foreground dark:bg-white/10',
      )}
    >
      <Icon className="size-4" />
    </span>
  );
}

function DayChip({
  selected,
  disabled,
  caption,
  onClick,
  ariaLabel,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  caption: React.ReactNode;
  onClick: () => void;
  ariaLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex min-w-0 flex-col items-start rounded-lg border px-2 py-1.5 text-left transition-colors @[20rem]:px-3 @[34rem]:min-w-[5.5rem]',
        selected
          ? 'border-primary bg-primary/5 ring-1 ring-primary/20 dark:bg-primary/15'
          : 'border-border hover:bg-muted/50 dark:border-white/15 dark:hover:bg-white/5',
      )}
    >
      <span
        className={cn(
          'flex h-4 items-center text-[11px] leading-none',
          selected ? 'text-primary/80' : 'text-muted-foreground',
        )}
      >
        {caption}
      </span>
      <span
        className={cn(
          'max-w-full truncate text-[13px] font-medium @[20rem]:text-sm',
          selected && 'text-primary',
        )}
      >
        {children}
      </span>
    </button>
  );
}

/**
 * Soat — erkin kiritish EMAS, `TIME_STEP_MINUTES` qadamli ro'yxat
 * (`timeSlotOptions`): «18:12» kabi tasodifiy daqiqa mijozga aytiladigan
 * vaqt emas, o'tib ketgan soat esa ro'yxatda umuman yo'q.
 */
function TimeSelect({
  value,
  onChange,
  options,
  ariaLabel,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  ariaLabel: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Select value={value || undefined} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger
        aria-label={ariaLabel}
        className="h-10 w-full min-w-0 tabular-nums @[20rem]:w-[8rem]"
      >
        <SelectValue placeholder={t('timeWindow.pickTime')} />
      </SelectTrigger>
      <SelectContent className="max-h-64">
        {options.map((slot) => (
          <SelectItem key={slot} value={slot} className="tabular-nums">
            {slot}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
