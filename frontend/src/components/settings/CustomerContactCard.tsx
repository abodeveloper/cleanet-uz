import { Contact, MapPin, Phone, Plus, Trash2, type LucideIcon } from 'lucide-react';
import { WorkshopLocationPicker } from '@/components/attendance/WorkshopLocationPicker';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { SectionHeader } from '@/components/common';
import {
  SOCIAL_BRAND,
  SOCIAL_ICON,
  SOCIAL_PLACEHOLDER,
  type SocialIcon,
} from '@/components/common/social-icons';
import { FormInput } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { CompanySettingsFormData } from '@/modules/auth';
import {
  CONTACT_PHONES_MAX,
  SOCIAL_KINDS,
  type SocialKind,
} from '@/modules/auth/schemas/contact-links-form';

type Form = UseFormReturn<CompanySettingsFormData>;

/**
 * Mijoz ko'radigan aloqa — BITTA joyda: telefonlar, manzil va ijtimoiy
 * tarmoqlar. Ilgari «Mijozlar uchun telefon» korxona kartasida, qo'shimcha
 * raqamlar esa pastda alohida turardi va bitta sahifada uch xil telefon
 * maydoni chiqardi. Birinchi telefon — asosiy (`customerPhone`, bot va
 * «Qo'ng'iroq qilish» shuni ishlatadi), qolganlari `contactLinks.phones`.
 *
 * Har qator BIR XIL shaklda — chapda belgi va nom, o'rtada to'liq kenglikdagi
 * maydon, o'ngda olib tashlash — telefon ham, tarmoq ham bir chiziqda tursin.
 * Yonidagi «bot ko'rinishi» ATAYLAB yo'q: u maydonlarni yarmigacha siqib
 * qo'yardi (foydalanuvchi rad etgan).
 *
 * Tarmoqlar — qat'iy maydonlar emas, «Tarmoq qo'shish» ro'yxati: har
 * korxonada boshqa tarmoq bor, bo'sh maydonlar esa formani shishirardi.
 */
export function CustomerContactCard({ form }: { form: Form }) {
  const { t } = useTranslation();
  const phones = form.watch('contactLinks.phones') ?? [];
  const socials = form.watch('contactLinks.socials') ?? [];
  const used = new Set(socials.map((s) => s.kind));
  const free = SOCIAL_KINDS.filter((k) => !used.has(k));

  // Tekshiruv bu yerda ishga tushirilMAYDI: yangi bo'sh qator qo'shilishi
  // bilan qizil xato chiqardi — odam hali hech narsa yozmagan edi.
  // Xato yozilganda (`reValidateMode`) yoki saqlashda ko'rinadi.
  const setPhones = (next: string[]) =>
    form.setValue('contactLinks.phones', next, { shouldDirty: true });
  const setSocials = (next: typeof socials) =>
    form.setValue('contactLinks.socials', next, { shouldDirty: true });
  // Radius bu yerda ko'rsatilmaydi va server uni tegmaydi (`withWorkshopLocation`).
  const workshop = form.watch('workshopLocation') ?? null;
  const setWorkshop = (next: { lat: number; lng: number } | null) => {
    form.setValue('workshopLocation', next ? { lat: next.lat, lng: next.lng } : null, {
      shouldDirty: true,
    });
    form.setValue('workshopLocationTouched', true);
  };
  const brand = (kind: SocialKind) =>
    SOCIAL_BRAND[kind] ?? t('settings.company.contactLinks.website');

  return (
    <Card>
      <SectionHeader
        icon={Contact}
        title={t('settings.company.contactLinks.title')}
        description={t('settings.company.contactLinks.description')}
      />
      <CardContent className="space-y-7">
        <Section
          title={t('settings.company.contactLinks.phones')}
          hint={t('settings.company.customerPhoneHint')}
          action={
            phones.length < CONTACT_PHONES_MAX ? (
              <Button type="button" variant="outline" size="sm" onClick={() => setPhones([...phones, ''])}>
                <Plus className="size-4" />
                {t('settings.company.contactLinks.addPhone')}
              </Button>
            ) : null
          }
        >
          <Row icon={Phone} label={t('settings.company.contactLinks.main')}>
            <FormInput<CompanySettingsFormData> name="customerPhone" label="" phone />
          </Row>
          {phones.map((_, index) => (
            <Row
              key={index}
              icon={Phone}
              label={t('settings.company.contactLinks.extraPhone')}
              onRemove={() => setPhones(phones.filter((__, i) => i !== index))}
              removeLabel={t('settings.company.contactLinks.removePhone')}
            >
              <FormInput<CompanySettingsFormData> name={`contactLinks.phones.${index}`} label="" phone />
            </Row>
          ))}
          <Row icon={MapPin} label={t('settings.company.contactLinks.addressLabel')}>
            <FormInput<CompanySettingsFormData>
              name="address"
              label=""
              placeholder={t('settings.company.contactLinks.addressPlaceholder')}
            />
          </Row>
        </Section>

        <Section
          focusKey="workshopLocation"
          title={t('settings.company.contactLinks.mapTitle')}
          hint={t('settings.company.contactLinks.mapHint')}
          action={null}
        >
          <WorkshopLocationPicker
            zone={false}
            value={workshop ? { ...workshop, radius: 0 } : null}
            onChange={setWorkshop}
            emptyText={t('settings.company.contactLinks.mapEmpty')}
          />
        </Section>

        <Section
          title={t('settings.company.contactLinks.socials')}
          hint={t('settings.company.contactLinks.socialsHint')}
          action={
            free.length ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="sm">
                    <Plus className="size-4" />
                    {t('settings.company.contactLinks.addSocial')}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {free.map((kind) => {
                    const Icon = SOCIAL_ICON[kind];
                    return (
                      <DropdownMenuItem
                        key={kind}
                        onSelect={() => setSocials([...socials, { kind, value: '' }])}
                      >
                        <Icon className="size-4" strokeWidth={2} />
                        {brand(kind)}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null
          }
        >
          {socials.length ? (
            socials.map((s, index) => (
              <Row
                key={s.kind}
                icon={SOCIAL_ICON[s.kind]}
                label={brand(s.kind)}
                onRemove={() => setSocials(socials.filter((__, i) => i !== index))}
                removeLabel={t('settings.company.contactLinks.removeSocial')}
              >
                <FormInput<CompanySettingsFormData>
                  name={`contactLinks.socials.${index}.value`}
                  label=""
                  placeholder={t('settings.company.contactLinks.example', { value: SOCIAL_PLACEHOLDER[s.kind] })}
                  autoComplete="off"
                />
              </Row>
            ))
          ) : (
            <p className="rounded-lg bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
              {t('settings.company.contactLinks.socialsEmpty')}
            </p>
          )}
        </Section>
      </CardContent>
    </Card>
  );
}

function Section({
  title,
  hint,
  action,
  focusKey,
  children,
}: {
  title: string;
  hint: string;
  /** `?focus=` shu bo'lakka olib keladi (`useFocusTarget`). */
  focusKey?: string;
  action: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3" data-focus={focusKey}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-sm font-medium">{title}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        {action}
      </div>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

/** Chapda belgi + nom, o'rtada maydon, o'ngda olib tashlash (yoki bo'sh joy — qatorlar tekis tursin). */
function Row({
  icon: Icon,
  label,
  onRemove,
  removeLabel,
  children,
}: {
  icon: LucideIcon | SocialIcon;
  label: string;
  onRemove?: () => void;
  removeLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 max-sm:flex-wrap max-sm:gap-y-1.5">
      {/* Telefonda nom maydon USTIDA: yonma-yon turganda raqam yarmida kesilardi. */}
      <span className="flex w-40 shrink-0 items-center gap-2 text-sm text-muted-foreground max-sm:w-full sm:h-11">
        <Icon className="size-4 shrink-0" strokeWidth={2} />
        <span className="min-w-0 break-words">{label}</span>
      </span>
      <div className="min-w-0 flex-1">{children}</div>
      <span className={cn('flex h-11 w-9 shrink-0 items-center justify-center', !onRemove && 'max-sm:hidden')}>
        {onRemove ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 text-muted-foreground hover:text-destructive"
            aria-label={removeLabel}
            onClick={onRemove}
          >
            <Trash2 className="size-4" />
          </Button>
        ) : null}
      </span>
    </div>
  );
}
