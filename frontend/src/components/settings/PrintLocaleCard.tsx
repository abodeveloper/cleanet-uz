import { Printer } from 'lucide-react';
import { ChoiceRow, SectionHeader } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { PRINT_LOCALES } from '@/components/item-labels/use-print-locale';
import { useTranslation, type Locale } from '@/i18n';

/** Kalit qismlari: nom `locale.names.*`, yozuv `locale.scripts.*`. */
const OPTION_KEYS: Record<Locale, { name: string; script?: string }> = {
  'uz-Latn': { name: 'uzLatn', script: 'latin' },
  'uz-New': { name: 'uzNew', script: 'newLatin' },
  'uz-Cyrl': { name: 'uzCyrl', script: 'cyrillic' },
  ru: { name: 'ru' },
  en: { name: 'en' },
};

/**
 * Yorliq va chek tili — KORXONA sozlamasi. Xodimlar interfeysni har xil
 * tilda ishlatadi, mijoz qo'lidagi qog'oz esa bitta tilda chiqadi.
 */
export function PrintLocaleCard({
  value,
  onChange,
}: {
  value: Locale;
  onChange: (value: Locale) => void;
}) {
  const { t } = useTranslation();
  return (
    <Card>
      <SectionHeader
        icon={Printer}
        title={t('settings.company.printLocale.title')}
        description={t('settings.company.printLocale.description')}
      />
      <CardContent>
        <div role="radiogroup" className="space-y-2">
          {PRINT_LOCALES.map((locale) => {
            const keys = OPTION_KEYS[locale];
            const name = t(`locale.names.${keys.name}`);
            return (
              <ChoiceRow
                key={locale}
                checked={value === locale}
                title={keys.script ? `${name} · ${t(`locale.scripts.${keys.script}`)}` : name}
                hint={t(`settings.company.printLocale.hints.${keys.name}`)}
                onSelect={() => onChange(locale)}
              />
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
