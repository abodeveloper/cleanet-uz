import { useEffect, useState } from 'react';
import { Building2, House, Palette, Plus } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { SectionHeader } from '@/components/common';
import { segmentTabsList, segmentTabsShell, segmentTabsTrigger } from '@/components/common/segment-tabs';
import { FormInput, FormTextarea } from '@/components/forms';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import type { CompanySettingsFormData } from '@/modules/auth';
import { DEFAULT_BRAND, brandTones } from '@/modules/customer-app';
import { useAuthStore } from '@/stores/auth-store';
import type { BotTextLocale } from './CustomerBotSections';

const K = 'settings.company.customerBot.cabinet';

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
 * Kabinet ko'rinishi — mijozning ilovasi korxonaniki bo'lib ko'rinsin: logotip
 * turi (faqat belgi — yonida nom; nomli — nom qayta yozilmaydi) va asosiy rang.
 */
export function CabinetLookCard({ form }: Props) {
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
  // Standart rang birinchi, keyin logotipdan olinganlari.
  const swatches = [...new Set([DEFAULT_BRAND, ...suggested])];
  const custom = Boolean(color && !swatches.includes(color));

  return (
    <Card>
      <SectionHeader icon={Palette} title={t(`${K}.lookTitle`)} description={t(`${K}.lookDescription`)} />
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <p className="text-sm font-medium">{t(`${K}.logoQ`)}</p>
          <div className={segmentTabsShell}>
            <Tabs value={logo} onValueChange={(v) => setLogo(v as typeof logo)}>
              <TabsList className={segmentTabsList} aria-label={t(`${K}.logoQ`)}>
                {(['auto', 'mark', 'wordmark'] as const).map((k) => (
                  <TabsTrigger key={k} value={k} className={segmentTabsTrigger}>
                    {t(`${K}.logo.${k}`)}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
          <p className="text-sm text-muted-foreground">{t(`${K}.logoHint.${logo}`)}</p>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">{t(`${K}.colorQ`)}</p>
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
                    className={cn('size-11 rounded-xl', on && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')}
                    style={{ background: c }}
                  />
                  {c === DEFAULT_BRAND
                    ? t(`${K}.colorDefault`)
                    : t(`${K}.colorLogo`)}
                </button>
              );
            })}
            <label className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
              <span
                className={cn(
                  'relative flex size-11 items-center justify-center rounded-xl border border-dashed border-input',
                  custom && 'border-transparent ring-2 ring-foreground ring-offset-2 ring-offset-background',
                )}
                style={custom ? { background: color ?? undefined } : undefined}
              >
                {custom ? null : <Plus className="size-4" />}
                <input
                  type="color"
                  value={color ?? DEFAULT_BRAND}
                  onChange={(e) => setColor(e.target.value)}
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                  aria-label={t(`${K}.colorOther`)}
                />
              </span>
              {t(`${K}.colorOther`)}
            </label>
            <span
              className="mb-5 rounded-lg px-4 py-2.5 text-center text-sm font-semibold text-white max-sm:mb-0 max-sm:w-full"
              style={{ background: tones.accent }}
            >
              {t(`${K}.sample`)}
            </span>
          </div>
          {tones.adjusted ? (
            <p className="text-sm text-muted-foreground">{t(`${K}.adjusted`)}</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

/** Kabinet bosh sahifasining tepasidagi yozuv. */
export function CabinetHomeCard({ locale }: { locale: BotTextLocale }) {
  const { t } = useTranslation();
  const uz = locale === 'uz';
  return (
    <Card>
      <SectionHeader icon={House} title={t(`${K}.homeTitle`)} description={t(`${K}.homeDescription`)} />
      <CardContent className="grid items-start gap-4 md:grid-cols-2">
        <FormInput<CompanySettingsFormData>
          key={`slogan-${locale}`}
          name={uz ? 'customerBot.sloganUz' : 'customerBot.sloganRu'}
          label={t(`${K}.slogan`)}
          hint={t(`${K}.sloganHint`)}
          maxLength={80}
        />
        <FormInput<CompanySettingsFormData>
          key={`tagline-${locale}`}
          name={uz ? 'customerBot.taglineUz' : 'customerBot.taglineRu'}
          label={t(`${K}.tagline`)}
          hint={t(`${K}.taglineHint`)}
          maxLength={140}
        />
      </CardContent>
    </Card>
  );
}

/**
 * «Biz haqimizda» — Kabinetdagi korxona sahifasi. Ochilgan yil shu yerda:
 * ilgari u AI bo'limida edi va AI o'chiq korxonada umuman ko'rinmasdi, holbuki
 * mijoz uni shu sahifada o'qiydi (2026-12-23). Bot tavsifi bu yerga ATAYLAB
 * olinmadi: u BotFather oynasi uchun yozilgan.
 */
export function CabinetAboutCard({ locale }: { locale: BotTextLocale }) {
  const { t } = useTranslation();
  return (
    <Card>
      <SectionHeader icon={Building2} title={t(`${K}.aboutTitle`)} description={t(`${K}.aboutDescription`)} />
      <CardContent className="space-y-5">
        <FormTextarea<CompanySettingsFormData>
          key={locale}
          name={locale === 'uz' ? 'customerBot.aboutUz' : 'customerBot.aboutRu'}
          label={t(`${K}.about`)}
          placeholder={t(`${K}.aboutPh`)}
          hint={t(`${K}.aboutHint`)}
          maxLength={700}
          rows={3}
        />
        <div className="grid items-start gap-4 md:grid-cols-[12rem_minmax(0,1fr)]">
          <FormInput<CompanySettingsFormData>
            name="customerBot.aiFoundedYear"
            label={t(`${K}.foundedYear`)}
            placeholder={t(`${K}.foundedYearPh`)}
            maxLength={4}
          />
          <FormInput<CompanySettingsFormData>
            name="customerBot.aiLandmark"
            label={t(`${K}.landmark`)}
            placeholder={t(`${K}.landmarkPh`)}
            hint={t(`${K}.landmarkHint`)}
            maxLength={150}
          />
        </div>
      </CardContent>
    </Card>
  );
}
