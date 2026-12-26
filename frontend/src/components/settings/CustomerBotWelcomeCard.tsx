import { useRef, useState } from 'react';
import { Eye, Image as ImageIcon, MessageSquareText, Trash2, Upload } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { SectionHeader } from '@/components/common';
import { FormTextarea } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { appToast } from '@/lib/app-toast';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import type { CompanySettingsFormData } from '@/modules/auth';
import { paymentsApi } from '@/modules/payments/api/payments.api';
import { ITEM_KIND_OPTIONS, useServiceCatalog } from '@/modules/services';
import type { BotTextLocale } from './CustomerBotSections';
import { BOT_PREVIEW, previewAbout } from './customer-bot-preview';

const K = 'settings.company.customerBot.welcome';

type Props = {
  form: UseFormReturn<CompanySettingsFormData>;
  locale: BotTextLocale;
};

/**
 * `/start` salomlashuvi: tuzilma qat'iy, o'rtadagi matn va rasm — korxonaniki.
 * Namuna alohida oynada: yonma-yon turganda maydonlarni yarmigacha siqardi.
 */
export function CustomerBotWelcomeCard({ form, locale }: Props) {
  const { t } = useTranslation();
  const [previewing, setPreviewing] = useState(false);
  return (
    <Card>
      <SectionHeader
        icon={MessageSquareText}
        title={t(`${K}.title`)}
        description={t(`${K}.description`)}
        actionBelow
        action={
          <Button type="button" variant="outline" size="sm" onClick={() => setPreviewing(true)}>
            <Eye className="size-4" />
            {t(`${K}.openPreview`)}
          </Button>
        }
      />
      <CardContent className="space-y-5">
        <FormTextarea<CompanySettingsFormData>
          key={locale}
          name={locale === 'uz' ? 'customerBot.welcomeUz' : 'customerBot.welcomeRu'}
          label={t(`${K}.text`)}
          maxLength={500}
          rows={3}
        />
        <WelcomePhoto form={form} />
      </CardContent>

      <Dialog open={previewing} onOpenChange={setPreviewing}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t(`${K}.preview`)}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <WelcomePreview form={form} locale={locale} />
            <p className="text-sm text-muted-foreground">{t(`${K}.previewHint`)}</p>
          </DialogBody>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function WelcomePhoto({ form }: { form: Props['form'] }) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const photo = form.watch('customerBot.welcomePhoto');
  const set = (url: string | null) =>
    form.setValue('customerBot.welcomePhoto', url, { shouldDirty: true });

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      set(await paymentsApi.uploadReceipt(file));
    } catch (err) {
      appToast.fromError(err);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <span className="flex h-12 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
        {photo ? (
          <img src={mediaUrl(photo) ?? undefined} alt="" className="size-full object-cover" />
        ) : (
          <ImageIcon className="size-5" />
        )}
      </span>
      <div className="min-w-40 flex-1">
        <p className="text-sm font-medium">{t(`${K}.photo`)}</p>
        <p className="text-sm text-muted-foreground">{t(`${K}.photoHint`)}</p>
      </div>
      <div className="flex gap-2 max-sm:w-full">
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg"
          className="hidden"
          onChange={(e) => {
            void upload(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <Button
          type="button"
          variant="outline"
          className="max-sm:flex-1"
          disabled={uploading}
          onClick={() => input.current?.click()}
        >
          <Upload className="size-4" />
          {t(uploading ? 'common.imageUpload.uploading' : photo ? 'common.imageUpload.replace' : `${K}.upload`)}
        </Button>
        {photo ? (
          <Button
            type="button"
            variant="outline"
            className="text-destructive hover:text-destructive"
            onClick={() => set(null)}
          >
            <Trash2 className="size-4" />
            {t('common.imageUpload.remove')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Salomdagi buyumlar — botdagi tartibda (`catalogItems`: turi, keyin nomi). */
function useBotItems(locale: BotTextLocale): string[] {
  const { data = [] } = useServiceCatalog();
  const rank = (kind?: string | null) =>
    (ITEM_KIND_OPTIONS as readonly string[]).indexOf(kind ?? 'other');
  return [
    ...new Set(
      data
        .filter((s) => s.isActive)
        .sort((a, b) => rank(a.itemKind) - rank(b.itemKind) || a.name.localeCompare(b.name))
        .map((s) => (locale === 'ru' && s.translations?.ru?.itemName) || s.itemName || s.name),
    ),
  ];
}

/** Mijoz Telegram'da oladigan xabar — saqlanmagan matn bilan ham. */
function WelcomePreview({ form, locale }: Props) {
  const name = form.watch('name')?.trim() ?? '';
  const bot = form.watch('customerBot');
  const intro = (locale === 'uz' ? bot.welcomeUz : bot.welcomeRu).trim();
  const items = useBotItems(locale);
  const p = BOT_PREVIEW[locale];
  const buttons = [...(bot.ordering ? [p.buttons.order] : []), p.buttons.prices];
  const next = bot.aiEnabled
    ? bot.ordering
      ? p.ask.join('\n')
      : p.askOnly
    : bot.ordering
      ? p.order
      : p.pricesOnly;
  return (
    <div className="rounded-xl bg-[#d7e3ec] p-3 dark:bg-[#0e1621]">
      <div className="overflow-hidden rounded-2xl rounded-bl-md bg-white text-sm leading-snug text-[#0f1419] shadow-sm dark:bg-[#182533] dark:text-[#e8eef3]">
        {bot.welcomePhoto ? (
          <img src={mediaUrl(bot.welcomePhoto) ?? undefined} alt="" className="max-h-48 w-full object-cover" />
        ) : null}
        <div className="space-y-3 px-3 py-2.5">
          <p className="font-semibold">{p.hello}</p>
          <p className="whitespace-pre-line break-words">
            <mark className="rounded-sm bg-emerald-200/70 text-inherit dark:bg-emerald-500/25">
              {intro || previewAbout(locale, name, items)}
            </mark>
          </p>
          <p className="whitespace-pre-line">{next}</p>
        </div>
      </div>
      <div className="mt-2 space-y-1.5">
        {buttons.map((label) => (
          <span
            key={label}
            className={cn(
              'block rounded-lg px-2 py-2 text-center text-[13px] font-medium',
              // Botda yagona yashil — asosiy harakat.
              label === p.buttons.order
                ? 'bg-emerald-700 text-white'
                : 'bg-white/75 text-[#0f1419] dark:bg-[#2b5278]/60 dark:text-[#e8eef3]',
            )}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
