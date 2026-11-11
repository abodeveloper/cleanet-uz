import { Clock3, Minus, PackageOpen, Plus, Shuffle, Sunrise, Truck, type LucideIcon } from 'lucide-react';
import { ChoiceRow, InfoCallout, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import {
  DISPATCH_DELIVERY_PER_TRIP_LIMIT,
  DISPATCH_MODES,
  DISPATCH_PICKUP_AHEAD_LIMIT,
  type DispatchRules,
} from '@/modules/dispatch';

/**
 * «Buyurtmalarni haydovchilarga taqsimlash» — usul (qo'lda / tavsiya /
 * avtomatik) va avtomatikning uch qoidasi: mijozlarga borish vaqti, olib kelishda
 * «oldinda nechta», yetkazishda «bir safarga ko'pi bilan». Har qoida —
 * belgi, nom, bitta qator izoh va o'ngda boshqaruv (davomat sozlamalari
 * naqshi). O'z «Saqlash» tugmasi YO'Q — «Ish qoidalari» formasining bir
 * maydoni, sahifadagi umumiy saqlash bilan ketadi (alohida endpoint
 * `PUT /dispatch/settings` ni sahifa chaqiradi). Ilgari o'z tugmasi bor edi
 * va rahbar uni bossa, sahifadagi boshqa o'zgarishlar saqlanmay qolardi.
 */
export function DispatchSettingsCard({
  value: draft,
  onChange,
}: {
  value: DispatchRules | null | undefined;
  onChange: (next: DispatchRules) => void;
}) {
  const { t } = useTranslation();
  if (!draft) return null;
  const set = (patch: Partial<DispatchRules>) => onChange({ ...draft, ...patch });
  const K = 'dispatch.settings';

  return (
    <Card>
      <SectionHeader icon={Shuffle} title={t(`${K}.title`)} description={t(`${K}.hint`)} />
      <CardContent className="space-y-4">
        <div role="radiogroup" className="space-y-2">
          {DISPATCH_MODES.map((mode) => (
            <ChoiceRow
              key={mode}
              checked={draft.mode === mode}
              title={t(`${K}.mode.${mode}`)}
              hint={t(`${K}.modeHint.${mode}`)}
              onSelect={() => set({ mode })}
            />
          ))}
        </div>
        {draft.mode === 'auto' ? (
          <div className="space-y-3">
            <p className="text-sm font-semibold">{t(`${K}.autoTitle`)}</p>
            <div className="divide-y divide-border/60 rounded-xl border border-border/70">
              <RuleRow icon={Sunrise} title={t(`${K}.offers`)} hint={t(`${K}.offersHint`)}>
                <Input
                  type="time"
                  step={900}
                  aria-label={t(`${K}.offers`)}
                  className="h-9 w-28"
                  value={draft.offersFrom}
                  onChange={(e) => set({ offersFrom: e.target.value })}
                />
              </RuleRow>
              <RuleRow icon={Clock3} title={t(`${K}.hours`)} hint={t(`${K}.hoursHint`)}>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="time"
                    step={900}
                    aria-label={t(`${K}.from`)}
                    className="h-9 w-28"
                    value={draft.from}
                    onChange={(e) => set({ from: e.target.value })}
                  />
                  <span className="text-muted-foreground">–</span>
                  <Input
                    type="time"
                    step={900}
                    aria-label={t(`${K}.to`)}
                    className="h-9 w-28"
                    value={draft.to}
                    onChange={(e) => set({ to: e.target.value })}
                  />
                </div>
              </RuleRow>
              <RuleRow
                icon={PackageOpen}
                title={t(`${K}.pickupAhead`)}
                hint={t(`${K}.pickupAheadHint`, { count: draft.pickupAhead })}
              >
                <CountStepper
                  value={draft.pickupAhead}
                  max={DISPATCH_PICKUP_AHEAD_LIMIT}
                  label={t(`${K}.pickupAhead`)}
                  onChange={(pickupAhead) => set({ pickupAhead })}
                />
              </RuleRow>
              <RuleRow
                icon={Truck}
                title={t(`${K}.deliveryPerTrip`)}
                hint={t(`${K}.deliveryPerTripHint`, { count: draft.deliveryPerTrip })}
              >
                <CountStepper
                  value={draft.deliveryPerTrip}
                  max={DISPATCH_DELIVERY_PER_TRIP_LIMIT}
                  label={t(`${K}.deliveryPerTrip`)}
                  onChange={(deliveryPerTrip) => set({ deliveryPerTrip })}
                />
              </RuleRow>
            </div>
            <p className="text-sm font-semibold">{t(`${K}.whenTitle`)}</p>
            <div className="divide-y divide-border/60 rounded-xl border border-border/70">
              {(['Piece', 'Fixed', 'Evening'] as const).map((key) => (
                <div key={key} className="px-4 py-3">
                  <p className="text-sm font-medium">{t(`${K}.when${key}`)}</p>
                  <p className="text-xs text-muted-foreground">{t(`${K}.when${key}Hint`)}</p>
                </div>
              ))}
            </div>
            <InfoCallout tone="info" title={t(`${K}.whoTitle`)}>
              {t(`${K}.who`)}
            </InfoCallout>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** Bitta qoida: belgi, nom, bir qator izoh — boshqaruv o'ngda (telefonda ostida). */
function RuleRow({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium">{title}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** − 4 + — son 1 dan `max` gacha; klaviaturadan ham yoziladi. */
function CountStepper({
  value,
  max,
  label,
  onChange,
}: {
  value: number;
  max: number;
  label: string;
  onChange: (value: number) => void;
}) {
  const { t } = useTranslation();
  const clamp = (n: number) => Math.min(max, Math.max(1, Math.round(n) || 1));
  return (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-9"
        aria-label={t('dispatch.settings.less')}
        disabled={value <= 1}
        onClick={() => onChange(clamp(value - 1))}
      >
        <Minus className="size-4" />
      </Button>
      <Input
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        aria-label={label}
        className="h-9 w-14 text-center tabular-nums"
        value={value}
        onChange={(e) => onChange(clamp(Number(e.target.value)))}
      />
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-9"
        aria-label={t('dispatch.settings.more')}
        disabled={value >= max}
        onClick={() => onChange(clamp(value + 1))}
      >
        <Plus className="size-4" />
      </Button>
    </div>
  );
}
