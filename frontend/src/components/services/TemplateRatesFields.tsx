import { SegmentedChoice } from '@/components/services/SegmentedChoice';
import type { Scope } from '@/components/services/ScopePicker';
import { MoneyInput } from '@/components/ui/money-input';
import { useTranslation } from '@/i18n';
import { ownRate, rateKeys, setOwnRate, type RateKey, type TemplateRates } from '@/modules/services';

/**
 * Ishchi haqi: hammasiga bir xil yoki har turiga alohida (qalinini yuvish
 * og'irroq). Tanlov ochiq turadi — yashirilsa «hammasiga bir xilmi?» savoli chiqardi.
 */
export function TemplateRatesFields({
  scope,
  unit,
  items,
  value,
  onChange,
}: {
  scope: Scope;
  unit: string;
  items: { id: string; name: string }[];
  value: TemplateRates;
  onChange: (next: TemplateRates) => void;
}) {
  const { t } = useTranslation();
  const keys = rateKeys(scope);
  const label: Record<RateKey, string> = {
    washer: `${t('payrollSettings.washer')}, so‘m/${unit}`,
    packager: `${t('payrollSettings.packager')}, so‘m/${unit}`,
    onSite: `${t('roles.on_site_washer')}, so‘m/${unit}`,
  };
  const many = items.length > 1;
  const cols = { '--rates': `repeat(${keys.length}, minmax(0, 1fr))` } as React.CSSProperties;
  const row = 'grid grid-cols-(--rates) gap-2 sm:grid-cols-[11.125rem_minmax(0,1fr)] sm:items-center';
  const cells = 'contents sm:grid sm:grid-cols-(--rates) sm:gap-2';
  return (
    <div className="space-y-3 border-t border-border/70 px-4 py-3" data-rates>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <p className="text-sm font-medium">{t('servicesPage.fields.workerRates')}</p>
          <p className="text-xs text-muted-foreground">{t('servicesPage.templates.ratesHint')}</p>
        </div>
        {many ? (
          <SegmentedChoice
            label={t('servicesPage.fields.workerRates')}
            options={[
              { value: 'same', label: t('servicesPage.templates.ratesSame') },
              { value: 'each', label: t('servicesPage.templates.ratesEach') },
            ]}
            value={value.each ? 'each' : 'same'}
            onChange={(v) => onChange({ ...value, each: v === 'each' })}
            className="max-sm:w-full"
          />
        ) : null}
      </div>
      {many && value.each ? (
        <div className="space-y-2 max-sm:space-y-3" style={cols}>
          <div className={`${row} text-xs text-muted-foreground`}>
            <span className="max-sm:hidden" />
            <div className={cells}>
              {keys.map((k) => (
                <span key={k} className="self-end">
                  {label[k]}
                </span>
              ))}
            </div>
          </div>
          {items.map((x) => {
            const name = x.name || t('servicesPage.grid.unnamed');
            return (
              <div key={x.id} className={row}>
                <p className="text-sm font-medium wrap-break-word max-sm:col-span-full">{name}</p>
                <div className={cells}>
                  {keys.map((k) => (
                    <MoneyInput
                      key={k}
                      aria-label={`${name}: ${label[k]}`}
                      value={ownRate(value, x.id, k)}
                      onChange={(v) => onChange(setOwnRate(value, x.id, k, v))}
                      className="h-10 px-3"
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-3">
          {keys.map((k) => (
            <label key={k} className="block" data-rate={k}>
              <span className="mb-1.5 block text-xs text-muted-foreground">{label[k]}</span>
              <MoneyInput
                value={value.common[k]}
                onChange={(v) => onChange({ ...value, common: { ...value.common, [k]: v } })}
                className="h-10 px-3"
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
