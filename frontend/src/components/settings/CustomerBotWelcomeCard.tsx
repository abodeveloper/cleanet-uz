import { useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { ImageUpload, SectionHeader } from '@/components/common';
import { FormTextarea } from '@/components/forms';
import { Card, CardContent } from '@/components/ui/card';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import type { CompanySettingsFormData } from '@/modules/auth';
import { paymentsApi } from '@/modules/payments/api/payments.api';

type BotLocale = 'uz' | 'ru';

/**
 * Botdagi QAT'IY qismlar — jonli ko'rinish uchun bot matnining aksi
 * (`telegram-customer-copy.ts` → `welcome`). Faqat ko'rinish: bot o'z
 * matnini serverdan oladi, bu yerda o'zgartirish botga ta'sir qilmaydi.
 */
const FIXED: Record<
  BotLocale,
  {
    fallback: string;
    cta: string;
    muted: string;
    /** Qatorlar — botdagi `prospectKeyboard` bilan bir xil joylashuv. */
    rows: string[][];
  }
> = {
  uz: {
    fallback: 'Rasmiy mijoz boti.',
    cta: 'Telefon raqamingizni ulashing — buyurtmalaringiz, hisobingiz va to‘lov shu yerda bo‘ladi.',
    muted: 'Ulashmasdan ham buyurtma berish va narxlarni ko‘rish mumkin.',
    rows: [
      ['🧺 Buyurtma berish'],
      ['📱 Raqamni ulashish'],
      ['💰 Narxlar', '📞 Aloqa'],
      ['🌐 Til · Язык'],
    ],
  },
  ru: {
    fallback: 'Официальный бот для клиентов.',
    cta: 'Поделитесь номером телефона — здесь будут ваши заказы, счёт и оплата.',
    muted: 'Без номера тоже можно оформить заказ и посмотреть цены.',
    rows: [
      ['🧺 Оформить заказ'],
      ['📱 Отправить номер'],
      ['💰 Цены', '📞 Контакты'],
      ['🌐 Til · Язык'],
    ],
  },
};

type Props = {
  form: UseFormReturn<CompanySettingsFormData>;
};

/**
 * `/start` salomlashuvi: tuzilma qat'iy (nom, raqam ulashish chaqirig'i,
 * menyu), o'rtadagi matn va banner — korxonaniki. Ilgari matn hamma
 * korxonada bir xil edi va «Gilam va parda yuvish» deb qotirilgan edi.
 * O'ngda — mijoz Telegram'da ko'radigan xabar, yozilayotgan paytda.
 */
export function CustomerBotWelcomeCard({ form }: Props) {
  const { t } = useTranslation();
  const [locale, setLocale] = useState<BotLocale>('uz');
  const [uploading, setUploading] = useState(false);

  const name = form.watch('name')?.trim() || t('settings.company.customerBot.welcome.companyFallback');
  const textUz = form.watch('customerBot.welcomeUz') ?? '';
  const textRu = form.watch('customerBot.welcomeRu') ?? '';
  const photo = form.watch('customerBot.welcomePhoto');
  const intro = (locale === 'uz' ? textUz : textRu).trim();
  const fixed = FIXED[locale];

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const url = await paymentsApi.uploadReceipt(file);
      form.setValue('customerBot.welcomePhoto', url, { shouldDirty: true });
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card>
      <SectionHeader
        icon={MessageSquareText}
        title={t('settings.company.customerBot.welcome.title')}
        description={t('settings.company.customerBot.welcome.description')}
      />
      <CardContent className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <FormTextarea<CompanySettingsFormData>
            name="customerBot.welcomeUz"
            label={t('settings.company.customerBot.welcome.textUz')}
            placeholder={t('settings.company.customerBot.welcome.placeholderUz')}
            hint={t('settings.company.customerBot.welcome.counter', {
              count: textUz.length,
              max: 500,
            })}
            rows={4}
          />
          <FormTextarea<CompanySettingsFormData>
            name="customerBot.welcomeRu"
            label={t('settings.company.customerBot.welcome.textRu')}
            placeholder={t('settings.company.customerBot.welcome.placeholderRu')}
            hint={t('settings.company.customerBot.welcome.ruHint')}
            rows={4}
          />
          <div className="space-y-1.5">
            <p className="text-sm font-medium">
              {t('settings.company.customerBot.welcome.photo')}
            </p>
            <ImageUpload
              value={photo}
              isUploading={uploading}
              accept="image/png,image/jpeg"
              hint={t('settings.company.customerBot.welcome.photoHint')}
              onFileSelected={(file) => void upload(file)}
              onRemove={() =>
                form.setValue('customerBot.welcomePhoto', null, {
                  shouldDirty: true,
                })
              }
            />
          </div>
        </div>

        {/* Jonli ko'rinish — Telegram xabari kabi. */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">
              {t('settings.company.customerBot.welcome.preview')}
            </p>
            <div className="inline-flex rounded-lg border border-border/70 p-0.5 text-xs">
              {(['uz', 'ru'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLocale(l)}
                  className={cn(
                    'rounded-md px-2 py-0.5 font-medium transition-colors',
                    locale === l
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {l === 'uz' ? 'UZ' : 'RU'}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-2xl bg-[#d7e3ec] p-3 dark:bg-[#0e1621]">
            <div className="overflow-hidden rounded-2xl rounded-bl-md bg-white text-[13px] leading-snug text-[#0f1419] shadow-sm dark:bg-[#182533] dark:text-[#e8eef3]">
              {photo ? (
                <img
                  src={mediaUrl(photo) ?? undefined}
                  alt=""
                  className="max-h-48 w-full object-cover"
                />
              ) : null}
              <div className="space-y-2 px-3 py-2.5">
                <p className="font-semibold">🧺 {name}</p>
                <p className="whitespace-pre-line">{intro || fixed.fallback}</p>
                <p>{fixed.cta}</p>
                <p className="italic opacity-70">{fixed.muted}</p>
              </div>
            </div>
            <div className="mt-2 space-y-1.5">
              {fixed.rows.map((row, r) => (
                <div key={row.join()} className="flex gap-1.5">
                  {row.map((b) => (
                    <span
                      key={b}
                      className={cn(
                        'flex-1 truncate rounded-lg bg-white/70 px-2 py-1.5 text-center text-[12px] font-medium text-[#0f1419] dark:bg-[#2b5278]/60 dark:text-[#e8eef3]',
                        // Botda yagona yashil asosiy harakat.
                        r === 0 && 'bg-emerald-500 text-white dark:bg-emerald-600',
                      )}
                    >
                      {b}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {t('settings.company.customerBot.welcome.fixedHint')}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
