import { useEffect, useState } from 'react';
import { Shuffle } from 'lucide-react';
import { ChoiceRow, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import {
  DISPATCH_MODES,
  useDispatchSettings,
  useSaveDispatchSettings,
  type DispatchRules,
} from '@/modules/dispatch';

/**
 * «Buyurtmalarni haydovchilarga taqsimlash» — usul (qo'lda / tavsiya /
 * avtomatik), avtomatik soatlar va bir haydovchidagi chegara. O'z
 * «Saqlash» tugmasi bilan: korxona formasi bilan aralashmaydi (alohida
 * endpoint, `PUT /dispatch/settings`). Soat va chegara faqat avtomatikda.
 */
export function DispatchSettingsCard() {
  const { t } = useTranslation();
  const { data } = useDispatchSettings();
  const save = useSaveDispatchSettings();
  const [draft, setDraft] = useState<DispatchRules | null>(null);
  useEffect(() => {
    if (data) setDraft(data);
  }, [data]);
  if (!draft) return null;
  const set = (patch: Partial<DispatchRules>) => setDraft({ ...draft, ...patch });
  const changed = JSON.stringify(draft) !== JSON.stringify(data);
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
          <div className="space-y-4 rounded-xl bg-muted/40 p-3 dark:bg-white/5">
            <div className="space-y-1.5">
              <p className="text-sm font-medium">{t(`${K}.hours`)}</p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  {t(`${K}.from`)}
                  <Input
                    type="time"
                    className="h-9 w-28"
                    value={draft.from}
                    onChange={(e) => set({ from: e.target.value })}
                  />
                </label>
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  {t(`${K}.to`)}
                  <Input
                    type="time"
                    className="h-9 w-28"
                    value={draft.to}
                    onChange={(e) => set({ to: e.target.value })}
                  />
                </label>
              </div>
              <p className="text-xs text-muted-foreground">{t(`${K}.hoursHint`)}</p>
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">{t(`${K}.maxOpen`)}</p>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={0}
                  max={50}
                  className="h-9 w-24"
                  value={draft.maxOpen}
                  onChange={(e) => set({ maxOpen: Math.max(0, Number(e.target.value) || 0) })}
                />
                <span className="text-sm text-muted-foreground">{t(`${K}.maxOpenUnit`)}</span>
              </div>
              <p className="text-xs text-muted-foreground">{t(`${K}.maxOpenHint`)}</p>
            </div>
          </div>
        ) : null}
        <Button
          type="button"
          disabled={!changed || save.isPending}
          onClick={() => save.mutate(draft)}
        >
          {save.isPending ? t('common.actions.saving') : t('common.actions.save')}
        </Button>
      </CardContent>
    </Card>
  );
}
