import { useState } from 'react';
import { Check, RotateCcw, Scale, type LucideIcon } from 'lucide-react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { normalizeNumberInputValue } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { InfoCallout } from '@/components/common';
import { appToast } from '@/lib/app-toast';
import { useFormatDate, useTranslation } from '@/i18n';
import {
  DEFAULT_REWASH_WINDOW,
  rewashEffectiveNote,
  rewashLimitInvalid,
  useRewashRule,
  useSaveRewashRule,
  type RewashPenaltyMode,
  type RewashRule,
} from '@/modules/payroll';
import {
  RateInput,
  SettingsFieldRow,
  SettingsPanel,
  SettingsPanelHead,
} from './settings-form-parts';

/**
 * Tanlanadigan rejimlar — IKKITA. `rate_threshold` ATAYLAB yo'q: qaytarish
 * foizi keyingi ishga qarab o'zgaradi, ya'ni allaqachon yozilgan jarimani
 * qaytarib olish kerak bo'lardi. `flat_if_any` («Bir martalik») ham yo'q:
 * u oylik sanoq edi, limit esa endi ISHGA bog'liq (oxirgi N ta ish).
 */
const REWASH_MODES: { id: RewashPenaltyMode; icon: LucideIcon }[] = [
  { id: 'per_return', icon: RotateCcw },
  { id: 'free_quota', icon: Scale },
];

interface Form {
  enabled: boolean;
  mode: RewashPenaltyMode;
  amount: string;
  quota: string;
  window: string;
  internal: string;
  client: string;
}

/** Oyna kutilayotgan o'zgarish bo'lsa O'SHANI ochadi — aks holda uni bilmay bosib ketardi. */
function formOf(r: RewashRule): Form {
  return {
    enabled: r.enabled,
    mode: r.mode === 'per_return' ? 'per_return' : 'free_quota',
    amount: normalizeNumberInputValue(r.amount),
    quota: normalizeNumberInputValue(String(r.freeQuota ?? 0)),
    window: normalizeNumberInputValue(String(r.windowSize || DEFAULT_REWASH_WINDOW)),
    internal: normalizeNumberInputValue(r.internalWasherPercent),
    client: normalizeNumberInputValue(r.clientWasherPercent),
  };
}

const pct = (v: string) => Math.min(100, Math.max(0, Number(v) || 0));

/**
 * Qayta yuvish qoidasi — «Qayta yuvish → Qoida» dan ochiladi.
 *
 * Qoida VERSIYALANADI (`PUT /payroll/rewash/rule`): yoqilgan qoidaning
 * o'zgarishi keyingi oy boshidan kuchga kiradi, o'chirish va o'chiqdan
 * yoqish — darhol. Oyna buni SAQLASHDAN OLDIN aytadi (`rewashEffectiveNote`,
 * backend bilan bir xil qoida) — aks holda rahbar «saqladim, ishlayapti»
 * deb o'ylab, oy oxirigacha eski qoida ishlayotganini bilmay qolardi.
 */
export function RewashRuleDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const { data: state } = useRewashRule();
  const save = useSaveRewashRule();
  const base = state ? (state.pending ?? state.current) : null;
  const [form, setForm] = useState<Form | null>(() => (base ? formOf(base) : null));
  const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));

  useOnValueChange(open, (isOpen) => {
    if (isOpen && base) setForm(formOf(base));
  });

  if (!form || !state) return null;
  const packagerFrom = (v: string) => 100 - pct(v);
  const input = {
    enabled: form.enabled,
    mode: form.mode,
    amount: Number(form.amount) || 0,
    freeQuota: Math.floor(Number(form.quota) || 0),
    windowSize: Math.floor(Number(form.window) || 0),
    internalWasherPercent: pct(form.internal),
    clientWasherPercent: pct(form.client),
  };
  const limitInvalid = form.enabled && rewashLimitInvalid(input);
  const note = rewashEffectiveNote(state.current, input, new Date(), state.locked);
  const noteText =
    note.reason === 'scheduled'
      ? t('rewashPage.dialog.scheduled', { date: formatDateAbsolute(note.from) })
      : t(`rewashPage.dialog.now.${note.reason}`);

  const submit = () => {
    save.mutate(input, {
        onSuccess: (res) => {
          if (res.status === 'scheduled' && res.pending?.effectiveFrom) {
            appToast.success('rewashPage.toast.scheduled', {
              date: formatDateAbsolute(res.pending.effectiveFrom),
            });
          } else if (res.status === 'applied') {
            appToast.success('rewashPage.toast.applied');
          } else {
            appToast.success('rewashPage.toast.unchanged');
          }
          onOpenChange(false);
        },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('rewashPage.rule.title')}</DialogTitle>
          <DialogDescription>{t('rewashPage.dialog.description')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <SettingsPanel>
            <SettingsFieldRow label={t('rewashPage.rule.enabled')}>
              <div className="flex justify-end">
                <Switch
                  checked={form.enabled}
                  onCheckedChange={(enabled) => set({ enabled })}
                  aria-label={t('rewashPage.rule.enabled')}
                />
              </div>
            </SettingsFieldRow>
          </SettingsPanel>

          <div
            className={cn('space-y-4', !form.enabled && 'pointer-events-none opacity-50')}
          >
            <div className="space-y-2">
              {REWASH_MODES.map(({ id: mode, icon: Icon }) => {
                const active = form.mode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    disabled={!form.enabled}
                    onClick={() => set({ mode })}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all',
                      active
                        ? 'border-primary bg-card shadow-sm dark:border-primary/60 dark:bg-elevated'
                        : 'border-transparent bg-muted/55 hover:bg-muted dark:bg-muted/35 dark:hover:bg-muted/55',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-full transition-colors',
                        active
                          ? 'bg-primary/15 text-primary'
                          : 'bg-card text-muted-foreground dark:bg-background',
                      )}
                    >
                      <Icon className="size-4" strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                        {t(`payrollSettings.rewashModes.${mode}`)}
                        {/* Odatiy qoida (`DEFAULT_REWASH_MODE`): xatoni takroriy xatodan ajratadi. */}
                        {mode === 'free_quota' ? (
                          <Badge variant="success" className="px-1.5 py-0 text-[10px] font-medium">
                            {t('rewashPage.rule.recommended')}
                          </Badge>
                        ) : null}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {t(`payrollSettings.rewashModes.${mode}Hint`)}
                      </span>
                    </span>
                    {active ? (
                      <span
                        className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
                        aria-hidden
                      >
                        <Check className="size-3 stroke-[3]" />
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <SettingsPanel>
              <div className="divide-y divide-border/50 dark:divide-white/10">
                <SettingsFieldRow label={t('payrollSettings.rewashAmount')}>
                  <RateInput
                    value={form.amount}
                    onChange={(amount) => set({ amount })}
                    suffix="so'm"
                  />
                </SettingsFieldRow>
                {form.mode === 'free_quota' ? (
                  <>
                    {/* Limit ISHGA bog'liq: «oxirgi N ta ishda K tasi bepul». */}
                    <SettingsFieldRow
                      label={t('payrollSettings.rewashWindow')}
                      hint={t('payrollSettings.rewashWindowHint')}
                    >
                      <RateInput
                        value={form.window}
                        onChange={(window) => set({ window })}
                        suffix={t('payrollSettings.rewashWindowSuffix')}
                      />
                    </SettingsFieldRow>
                    <SettingsFieldRow label={t('payrollSettings.rewashFreeQuota')}>
                      <RateInput
                        value={form.quota}
                        onChange={(quota) => set({ quota })}
                        suffix={t('payrollSettings.rewashFreeQuotaSuffix')}
                      />
                    </SettingsFieldRow>
                  </>
                ) : null}
              </div>
            </SettingsPanel>
            {form.mode === 'free_quota' ? (
              limitInvalid ? (
                <InfoCallout tone="warning">
                  {t('payrollSettings.rewashLimitInvalid')}
                </InfoCallout>
              ) : (
                <InfoCallout>
                  {t('payrollSettings.rewashLimitPreview', {
                    window: input.windowSize,
                    quota: input.freeQuota,
                    next: input.freeQuota + 1,
                  })}
                </InfoCallout>
              )
            ) : null}

            <SettingsPanel>
              <SettingsPanelHead
                icon={Scale}
                title={t('payrollSettings.rewashSplitTitle')}
                hint={t('payrollSettings.rewashSplitHint')}
              />
              <div className="divide-y divide-border/50 dark:divide-white/10">
                <SettingsFieldRow
                  label={t('payrollSettings.rewashSplitInternalWasher')}
                  hint={t('payrollSettings.rewashSplitPackagerHint', {
                    pct: packagerFrom(form.internal),
                  })}
                >
                  <RateInput
                    value={form.internal}
                    onChange={(internal) => set({ internal })}
                    suffix="%"
                  />
                </SettingsFieldRow>
                <SettingsFieldRow
                  label={t('payrollSettings.rewashSplitClientWasher')}
                  hint={t('payrollSettings.rewashSplitPackagerHint', {
                    pct: packagerFrom(form.client),
                  })}
                >
                  <RateInput
                    value={form.client}
                    onChange={(client) => set({ client })}
                    suffix="%"
                  />
                </SettingsFieldRow>
              </div>
            </SettingsPanel>
          </div>
          <InfoCallout tone={note.reason === 'off' || note.reason === 'enable' ? 'warning' : 'info'}>
            {noteText}
          </InfoCallout>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={submit} disabled={save.isPending || limitInvalid}>
            {save.isPending ? t('common.actions.saving') : t('common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
