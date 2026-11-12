import { Fragment } from 'react';
import { InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useServerDraft } from '@/hooks/useServerDraft';
import { useTranslation } from '@/i18n';
import {
  HEALTH_RULE_GROUPS,
  HEALTH_RULE_POINTS,
  type HealthRules,
  useHealthRules,
  useSaveHealthRules,
} from '@/modules/insights';

/**
 * Tahlil chegaralari: qaysi foizdan «e'tibor», qaysidan «jiddiy». Rahbar
 * o'zgartiradi, menejer faqat ko'radi (server ham `PUT` ni rahbarga beradi).
 */
export function HealthRulesDialog({
  open,
  onOpenChange,
  canEdit,
  showMoney,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canEdit: boolean;
  /** Pul ko'rsatkichlari (tushum, qarz) — faqat rahbarga. */
  showMoney: boolean;
}) {
  const { t } = useTranslation();
  const rules = useHealthRules(open);
  const save = useSaveHealthRules();
  // Draft serverdagi qiymat ustida (effektsiz sinxron): yopilganda tashlanadi.
  const { value, patch: patchDraft, reset } = useServerDraft<
    Partial<HealthRules>
  >(rules.data ?? {});
  const draft = rules.data ? (value as HealthRules) : null;

  const groups = HEALTH_RULE_GROUPS.filter((g) => showMoney || !g.money);

  const patch = (key: keyof HealthRules, side: 'warn' | 'crit', raw: string) => {
    if (!draft) return;
    patchDraft({ [key]: { ...draft[key], [side]: Number(raw) || 0 } });
  };

  const close = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const handleSave = async () => {
    if (!draft) return;
    await save.mutateAsync(draft);
    close(false);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('insights.rules.title')}</DialogTitle>
          <DialogDescription>{t('insights.rules.description')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {!draft ? (
            <LoadingState kind="data" />
          ) : (
            <>
              <div className="grid grid-cols-[1fr_5rem_5rem] items-center gap-x-3 gap-y-2 text-sm">
                <span />
                <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                  {t('insights.severity.warning')}
                </span>
                <span className="text-xs font-medium text-red-700 dark:text-red-300">
                  {t('insights.severity.critical')}
                </span>
                {groups.map((g) => (
                  <Fragment key={g.key}>
                    <span className="col-span-3 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t(`insights.rules.groups.${g.key}`)}
                    </span>
                    {g.rules.map((key) => (
                      <RuleRow
                        key={key}
                        label={t(`insights.rules.fields.${key}`)}
                        unit={
                          HEALTH_RULE_POINTS.includes(key)
                            ? t('insights.rules.unitPoints')
                            : '%'
                        }
                        warn={draft[key].warn}
                        crit={draft[key].crit}
                        disabled={!canEdit}
                        onWarn={(v) => patch(key, 'warn', v)}
                        onCrit={(v) => patch(key, 'crit', v)}
                      />
                    ))}
                  </Fragment>
                ))}
              </div>
              <InfoCallout tone="info">
                {canEdit ? t('insights.rules.hint') : t('insights.rules.readOnly')}
              </InfoCallout>
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => close(false)}>
            {t('common.actions.close')}
          </Button>
          {canEdit && (
            <Button
              type="button"
              disabled={!draft || save.isPending}
              onClick={() => void handleSave()}
            >
              {save.isPending ? t('common.actions.saving') : t('common.actions.save')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RuleRow({
  label,
  unit,
  warn,
  crit,
  disabled,
  onWarn,
  onCrit,
}: {
  label: string;
  /** «%» yoki «p.» — ulush o'zgarishi punktda. */
  unit: string;
  warn: number;
  crit: number;
  disabled: boolean;
  onWarn: (v: string) => void;
  onCrit: (v: string) => void;
}) {
  const field = (value: number, onChange: (v: string) => void) => (
    <div className="relative">
      <Input
        type="number"
        min={1}
        max={100}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="pr-7 tabular-nums"
      />
      <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-muted-foreground">
        {unit}
      </span>
    </div>
  );
  return (
    <>
      <span>{label}</span>
      {field(warn, onWarn)}
      {field(crit, onCrit)}
    </>
  );
}
