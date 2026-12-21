import { useState } from 'react';
import { Warehouse } from 'lucide-react';
import { InfoCallout, LoadingState, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n';
import { DEFAULT_FIELD_MODES, type FieldMode } from '@/lib/field-rules';
import { useMyCompany, useSaveWarehouse } from '@/modules/auth';
import { useWarehouseLocations } from '@/modules/orders';
import { slotCodes } from '@/modules/orders/utils/slot-layouts';
import { SlotCodeChip, SlotSettingsPanel, SlotSettingsPanelHead } from './slot-panels';

const MODES = ['off', 'optional', 'required'] as const;
const key = (suffix: string) => `settings.company.warehouseLocations.${suffix}`;

type Saved = { mode: FieldMode; rows: number };

/**
 * Ombor joylari — «Tsex sozlamalari → Joylar → Ombor» (egasi, 2026-12-21).
 * Ilgari Sozlamalardagi katta korxona formasida edi va o‘sha formaning
 * «Saqlash»i bilan ketardi; joylar Tsexga ko‘chgach, ombor o‘z so‘rovi bilan
 * saqlanadi (`saveWarehouse`), aks holda katta forma eski nusxani qaytarib
 * yozardi. Ombor bo‘limga bog‘lanmaydi, shuning uchun bo‘lim sahifasiga emas.
 */
export function WarehousePlaces() {
  const { data } = useMyCompany(true);
  if (!data) return <LoadingState kind="data" />;
  const saved: Saved = {
    mode: (data.fieldRules?.warehouse_location as FieldMode | undefined) ?? DEFAULT_FIELD_MODES.warehouse_location,
    rows: Number(data.warehouseLocations?.rows) || 0,
  };
  // Saqlangandan keyin forma yangi qiymatdan boshlanadi.
  return <WarehouseForm key={`${saved.mode}:${saved.rows}`} saved={saved} />;
}

function WarehouseForm({ saved }: { saved: Saved }) {
  const { t } = useTranslation();
  const save = useSaveWarehouse();
  const { data: map } = useWarehouseLocations(true);
  const [mode, setMode] = useState<FieldMode>(saved.mode);
  const [enabled, setEnabled] = useState(saved.rows > 0);
  // O‘chiq sxema yoqilganda 5 ta joy taklif qilinadi — bo‘sh maydon emas.
  const [rows, setRows] = useState(String(saved.rows || 5));
  const count = enabled ? Math.min(26, Math.max(1, Number(rows) || 1)) : 0;
  const codes = enabled ? slotCodes({ mode: 'linear', rows: count, columns: 1 }) : [];
  const dirty = mode !== saved.mode || count !== saved.rows;
  const outside = map?.outside ?? [];

  return (
    <Card>
      <SectionHeader icon={Warehouse} title={t(key('title'))} description={t(key('description'))} />
      <CardContent className="space-y-4">
        <SlotSettingsPanel>
          <SlotSettingsPanelHead
            title={t('settings.company.fieldRules.fields.warehouse_location.label')}
            hint={t('settings.company.fieldRules.fields.warehouse_location.hint')}
            trailing={
              <Select value={mode} onValueChange={(v) => setMode(v as FieldMode)}>
                <SelectTrigger className="w-full sm:w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MODES.map((m) => (
                    <SelectItem key={m} value={m}>
                      {t(`settings.company.fieldRules.modes.${m}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />
        </SlotSettingsPanel>
        <SlotSettingsPanel>
          <SlotSettingsPanelHead
            title={t(key('enabled'))}
            hint={t(key('enabledHint'))}
            trailing={<Switch checked={enabled} onCheckedChange={setEnabled} />}
          />
        </SlotSettingsPanel>
        {enabled ? (
          <SlotSettingsPanel>
            <SlotSettingsPanelHead title={t(key('slots'))} hint={t(key('slotsHint'))} />
            <div className="space-y-3 px-4 py-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{t(key('slotsCountLabel'))}</p>
                  <Input
                    type="number"
                    min={1}
                    max={26}
                    value={rows}
                    onChange={(e) => setRows(e.target.value)}
                    className="h-11 w-28 text-base font-semibold tabular-nums"
                  />
                </div>
                {codes.length ? (
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      {t(key('previewLabel'), { count: codes.length })}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {codes.map((code) => (
                        <SlotCodeChip key={code} code={code} />
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">{t(key('multiHint'))}</p>
            </div>
          </SlotSettingsPanel>
        ) : null}
        {enabled && outside.length ? (
          <InfoCallout tone="warning">
            {t('placeAreas.outsideWarning', { slots: outside.map((s) => `${s.code} (${s.itemCount})`).join(', ') })}
          </InfoCallout>
        ) : null}
        {dirty ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => {
                setMode(saved.mode);
                setEnabled(saved.rows > 0);
                setRows(String(saved.rows || 5));
              }}
            >
              {t('common.actions.cancel')}
            </Button>
            <Button type="button" disabled={save.isPending} onClick={() => save.mutate({ mode, rows: count })}>
              {t('common.actions.save')}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
