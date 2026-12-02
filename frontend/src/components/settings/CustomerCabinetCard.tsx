import { useEffect, useState } from 'react';
import { Palette } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { ChoiceRow, SectionHeader } from '@/components/common';
import { FormInput, FormTextarea } from '@/components/forms';
import { Card, CardContent } from '@/components/ui/card';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import type { CompanySettingsFormData } from '@/modules/auth';
import { DEFAULT_BRAND, brandTones } from '@/modules/customer-app';
import { useAuthStore } from '@/stores/auth-store';

type Props = { form: UseFormReturn<CompanySettingsFormData> };

/**
 * Logotipdagi asosiy ranglar — kichik kanvasda piksellar sanaladi; oq, qora
 * va kulrang (fon, matn) tashlanadi. Taklif xolos — rahbar tanlaydi.
 */
async function logoColors(src: string): Promise<string[]> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  const size = 40;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  const counts = new Map<string, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
    if (a < 200) continue;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max - min < 40 || max < 40 || min > 225) continue;
    const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
    const c = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    c.n += 1;
    c.r += r;
    c.g += g;
    c.b += b;
    counts.set(key, c);
  }
  const hex = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return [...counts.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, 3)
    .map((c) => '#' + hex(c.r / c.n) + hex(c.g / c.n) + hex(c.b / c.n));
}

/**
 * «Kabinet ko'rinishi» — mijozning Telegram ilovasi korxonaniki bo'lib
 * ko'rinsin: logotip turi (faqat belgi — yonida nom; nomli — nom qayta
 * yozilmaydi), asosiy rang (logotipdan taklif) va bosh sahifa shiori.
 * Forma maydoni — sahifadagi umumiy «Saqlash» bilan saqlanadi.
 */
export function CustomerCabinetCard({ form }: Props) {
  const { t } = useTranslation();
  const logoUrl = useAuthStore((s) => s.user?.companyLogoUrl ?? null);
  const logo = form.watch('customerBot.cabinetLogo');
  const color = form.watch('customerBot.cabinetColor');
  const [suggested, setSuggested] = useState<string[]>([]);

  useEffect(() => {
    const src = mediaUrl(logoUrl);
    if (!src) return;
    let alive = true;
    logoColors(src)
      .then((c) => alive && setSuggested(c))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [logoUrl]);

  const setLogo = (v: 'auto' | 'mark' | 'wordmark') =>
    form.setValue('customerBot.cabinetLogo', v, { shouldDirty: true });
  const setColor = (v: string | null) =>
    form.setValue('customerBot.cabinetColor', v, { shouldDirty: true });
  const tones = brandTones(color);
  const swatches = [...new Set([...suggested, DEFAULT_BRAND])];

  return (
    <Card>
      <SectionHeader
        icon={Palette}
        title={t('settings.company.customerBot.cabinet.title')}
        description={t('settings.company.customerBot.cabinet.description')}
      />
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <p className="text-sm font-medium">{t('settings.company.customerBot.cabinet.logoQ')}</p>
          <div role="radiogroup" className="space-y-2">
            {(['auto', 'mark', 'wordmark'] as const).map((k) => (
              <ChoiceRow
                key={k}
                checked={logo === k}
                onSelect={() => setLogo(k)}
                title={t(`settings.company.customerBot.cabinet.logo.${k}`)}
                hint={t(`settings.company.customerBot.cabinet.logoHint.${k}`)}
              />
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">{t('settings.company.customerBot.cabinet.colorQ')}</p>
          <div className="flex flex-wrap items-end gap-3">
            {swatches.map((c) => {
              const on = (color ?? DEFAULT_BRAND) === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c === DEFAULT_BRAND ? null : c)}
                  className="flex flex-col items-center gap-1 text-xs text-muted-foreground"
                >
                  <span
                    className={cn('size-11 rounded-xl', on && 'ring-2 ring-primary ring-offset-2 ring-offset-background')}
                    style={{ background: c }}
                  />
                  {c === DEFAULT_BRAND
                    ? t('settings.company.customerBot.cabinet.colorDefault')
                    : t('settings.company.customerBot.cabinet.colorLogo')}
                </button>
              );
            })}
            <label className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
              <input
                type="color"
                value={color ?? DEFAULT_BRAND}
                onChange={(e) => setColor(e.target.value)}
                className="size-11 cursor-pointer rounded-xl border border-dashed border-border bg-transparent p-1"
                aria-label={t('settings.company.customerBot.cabinet.colorOther')}
              />
              {t('settings.company.customerBot.cabinet.colorOther')}
            </label>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <span
              className="rounded-lg px-3 py-1.5 text-sm font-semibold text-white"
              style={{ background: tones.accent }}
            >
              {t('settings.company.customerBot.cabinet.sample')}
            </span>
            {tones.adjusted ? (
              <p className="text-xs text-muted-foreground">{t('settings.company.customerBot.cabinet.adjusted')}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-sm font-medium">{t('settings.company.customerBot.cabinet.sloganQ')}</p>
          <div className="grid gap-3 md:grid-cols-2">
            <FormInput<CompanySettingsFormData>
              name="customerBot.sloganUz"
              label={t('settings.company.customerBot.cabinet.sloganUz')}
              placeholder={t('settings.company.customerBot.cabinet.sloganPlaceholder')}
            />
            <FormInput<CompanySettingsFormData>
              name="customerBot.sloganRu"
              label={t('settings.company.customerBot.cabinet.sloganRu')}
              placeholder="Ваш ковёр снова засияет как новый"
            />
            <FormInput<CompanySettingsFormData>
              name="customerBot.taglineUz"
              label={t('settings.company.customerBot.cabinet.taglineUz')}
            />
            <FormInput<CompanySettingsFormData>
              name="customerBot.taglineRu"
              label={t('settings.company.customerBot.cabinet.taglineRu')}
            />
          </div>
          <p className="text-xs text-muted-foreground">{t('settings.company.customerBot.cabinet.sloganHint')}</p>
        </div>

        {/* «Biz haqimizda» — Kabinetdagi korxona sahifasi. Bot tavsifi bu yerga
            ATAYLAB olinmadi: u BotFather oynasi uchun yozilgan. */}
        <div className="space-y-3">
          <p className="text-sm font-medium">{t('settings.company.customerBot.cabinet.aboutQ')}</p>
          <div className="grid gap-3 md:grid-cols-2">
            <FormTextarea<CompanySettingsFormData>
              name="customerBot.aboutUz"
              label={t('settings.company.customerBot.cabinet.aboutUz')}
              placeholder={t('settings.company.customerBot.cabinet.aboutPlaceholder')}
              rows={4}
            />
            <FormTextarea<CompanySettingsFormData>
              name="customerBot.aboutRu"
              label={t('settings.company.customerBot.cabinet.aboutRu')}
              placeholder="Чистим ковры и шторы с 2015 года. Забираем и привозим сами."
              rows={4}
            />
          </div>
          <p className="text-xs text-muted-foreground">{t('settings.company.customerBot.cabinet.aboutHint')}</p>
        </div>
      </CardContent>
    </Card>
  );
}
