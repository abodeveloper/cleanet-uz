import { PairTable } from '@/components/services/PairTable';
import { SegmentedChoice } from '@/components/services/SegmentedChoice';
import type { Scope } from '@/components/services/ScopePicker';
import { MoneyInput } from '@/components/ui/money-input';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { ownRate, rateKeys, setOwnRate, type RateKey, type SavedRates, type TemplateRates } from '@/modules/services';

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
  saved,
  className,
}: {
  scope: Scope;
  unit: string;
  items: { id: string; name: string }[];
  value: TemplateRates;
  onChange: (next: TemplateRates) => void;
  /** «Narxlar» oynasi: bor turlarning haqi va joyi. */
  saved?: SavedRates;
  className?: string;
}) {
  const { t } = useTranslation();
  const keys = rateKeys(scope);
  const perUnit = t('serviceAddons.perUnit', { unit });
  const label: Record<RateKey, string> = {
    washer: `${t('payrollSettings.washer')}, ${perUnit}`,
    packager: `${t('payrollSettings.packager')}, ${perUnit}`,
    onSite: `${t('roles.on_site_washer')}, ${perUnit}`,
  };
  const many = items.length > 1;
  return (
    <div className={cn('space-y-3 border-t border-border/70 px-4 py-3', className)} data-rates>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <p className="text-sm font-semibold">{t('servicesPage.fields.workerRates')}</p>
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
      {/* Saqlangan haqi bor yolg'iz tur — o'ziniki: umumiy haq boshqa turdan qolgan bo'lishi mumkin. */}
      {(many ? value.each : saved) ? (
        <PairTable
          items={items}
          columns={keys.map((key) => ({ key, label: label[key] }))}
          field={(x, key, name) =>
            // Bu tur u yerda yuvilmaydi.
            saved && !rateKeys(saved[x.id].scope).includes(key) ? null : (
              <MoneyInput
                aria-label={name}
                value={ownRate(value, x.id, key, saved)}
                onChange={(v) => onChange(setOwnRate(value, x.id, key, v))}
                className="h-10 px-3"
              />
            )
          }
        />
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
