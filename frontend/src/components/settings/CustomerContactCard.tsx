import { Contact, Plus, Trash2 } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { SectionHeader } from '@/components/common';
import { FormInput } from '@/components/forms';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { CompanySettingsFormData } from '@/modules/auth';
import {
  CONTACT_PHONES_MAX,
  instagramHandle,
  telegramHandle,
} from '@/modules/auth/schemas/contact-links-form';
import { weekdaysText } from '@/modules/attendance/attendance-text';

type Form = UseFormReturn<CompanySettingsFormData>;

/**
 * Mijoz ko'radigan aloqa — BITTA joyda: telefonlar, manzil, Telegram,
 * Instagram. Ilgari «Mijozlar uchun telefon» korxona kartasida, qo'shimcha
 * raqamlar esa pastda alohida turardi va bitta sahifada uch xil telefon
 * maydoni chiqardi. Ro'yxatning birinchi qatori — asosiy raqam
 * (`customerPhone`, bot va «Qo'ng'iroq qilish» shuni ishlatadi), qolganlari
 * `contactLinks.phones`. O'ngda — botdagi «Aloqa» kartasining jonli ko'rinishi.
 */
export function CustomerContactCard({ form }: { form: Form }) {
  const { t } = useTranslation();
  const extra = form.watch('contactLinks.phones') ?? [];

  const setExtra = (next: string[]) =>
    form.setValue('contactLinks.phones', next, { shouldDirty: true, shouldValidate: true });

  return (
    <Card>
      <SectionHeader
        icon={Contact}
        title={t('settings.company.contactLinks.title')}
        description={t('settings.company.contactLinks.description')}
      />
      <CardContent className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-sm font-medium">{t('settings.company.contactLinks.phones')}</p>
            {/* Bitta ro'yxat: birinchi qator — asosiy raqam, qolgani qo'shimcha.
                O'ng ustun eni bir xil, maydonlar tekis tursin. */}
            <div className="flex items-start gap-2">
              <FormInput<CompanySettingsFormData>
                name="customerPhone"
                label=""
                phone
                className="min-w-0 flex-1"
              />
              <span className="flex h-11 w-20 shrink-0 items-center justify-center">
                <Badge variant="muted">{t('settings.company.contactLinks.main')}</Badge>
              </span>
            </div>
            {extra.map((_, index) => (
              <div key={index} className="flex items-start gap-2">
                <FormInput<CompanySettingsFormData>
                  name={`contactLinks.phones.${index}`}
                  label=""
                  phone
                  className="min-w-0 flex-1"
                />
                <span className="flex h-11 w-20 shrink-0 items-center justify-center">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-destructive"
                    aria-label={t('settings.company.contactLinks.removePhone')}
                    onClick={() => setExtra(extra.filter((__, i) => i !== index))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </span>
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {t('settings.company.customerPhoneHint')}
              </p>
              {extra.length < CONTACT_PHONES_MAX ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setExtra([...extra, ''])}
                >
                  <Plus className="size-4" />
                  {t('settings.company.contactLinks.addPhone')}
                </Button>
              ) : null}
            </div>
          </div>

          <FormInput<CompanySettingsFormData>
            name="address"
            label={t('settings.company.contactLinks.addressLabel')}
            placeholder={t('settings.company.contactLinks.addressPlaceholder')}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput<CompanySettingsFormData>
              name="contactLinks.telegram"
              label="Telegram"
              placeholder="@navoiy_gilam"
              hint={t('settings.company.contactLinks.telegramHint')}
              autoComplete="off"
            />
            <FormInput<CompanySettingsFormData>
              name="contactLinks.instagram"
              label="Instagram"
              placeholder="@navoiy.gilam"
              autoComplete="off"
            />
          </div>
        </div>

        <ContactPreview form={form} />
      </CardContent>
    </Card>
  );
}

/** Botdagi «📞 Aloqa» xabari — `formatCompanyContact` ning aksi (faqat ko'rinish). */
function ContactPreview({ form }: { form: Form }) {
  const { t } = useTranslation();
  const v = form.watch();
  const name = v.name?.trim() || t('settings.company.customerBot.welcome.companyFallback');
  const phones = [v.customerPhone?.trim() || v.phone?.trim(), ...(v.contactLinks?.phones ?? [])]
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p));
  const tg = v.contactLinks?.telegram ? telegramHandle(v.contactLinks.telegram) : null;
  const ig = v.contactLinks?.instagram ? instagramHandle(v.contactLinks.instagram) : null;
  const bot = v.customerBot;
  const hours = bot?.hoursEnabled
    ? `${weekdaysText(bot.days, (d) => t(`attendance.weekdays.${d}`))} ${bot.open}–${bot.close}`
    : null;
  const facts: [string, string][] = [
    ...(phones.length ? [[t('settings.company.contactLinks.phoneLabel'), phones.join(', ')] as [string, string]] : []),
    ...(v.address?.trim() ? [[t('settings.company.contactLinks.addressLabel'), v.address.trim()] as [string, string]] : []),
    ...(hours ? [[t('settings.company.contactLinks.hoursLabel'), hours] as [string, string]] : []),
    ...(tg ? [['Telegram', `@${tg}`] as [string, string]] : []),
    ...(ig ? [['Instagram', `@${ig}`] as [string, string]] : []),
  ];
  const buttons = [tg ? '✈️ Telegram' : null, ig ? '📷 Instagram' : null].filter(
    (b): b is string => Boolean(b),
  );

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        {t('settings.company.contactLinks.preview')}
      </p>
      <div className="rounded-2xl bg-[#d7e3ec] p-3 dark:bg-[#0e1621]">
        <div className="space-y-2 rounded-2xl rounded-bl-md bg-white px-3 py-2.5 text-[13px] leading-snug text-[#0f1419] shadow-sm dark:bg-[#182533] dark:text-[#e8eef3]">
          <p className="font-semibold">📞 {name}</p>
          {facts.length ? (
            <div className="space-y-0.5 border-l-[3px] border-[#3390ec] pl-2">
              {facts.map(([label, value]) => (
                <p key={label} className="break-words">
                  {label}: <span className="font-semibold">{value}</span>
                </p>
              ))}
            </div>
          ) : (
            <p className="opacity-70">{t('settings.company.contactLinks.previewEmpty')}</p>
          )}
        </div>
        {buttons.length ? (
          <div className="mt-1.5 flex gap-1.5">
            {buttons.map((b) => (
              <span
                key={b}
                className="flex-1 truncate rounded-lg bg-white/70 px-2 py-1.5 text-center text-[12px] font-medium text-[#0f1419] dark:bg-[#2b5278]/60 dark:text-[#e8eef3]"
              >
                {b}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
