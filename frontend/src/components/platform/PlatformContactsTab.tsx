import type { FormEvent } from 'react';
import { PhoneCall } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { LoadingState, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  usePlatformSettings,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';

type ContactKey =
  | 'supportPhone'
  | 'salesPhone'
  | 'contactTelegram'
  | 'contactTelegramChannel'
  | 'contactEmail'
  | 'contactInstagram'
  | 'contactWebsite'
  | 'platformVersion';

type ContactField = {
  key: ContactKey;
  id: string;
  labelKey: string;
  hintKey?: string;
  placeholder: string;
  type?: string;
};

const FIELDS: ContactField[] = [
  {
    key: 'supportPhone',
    id: 'support-phone',
    labelKey: 'settings.platform.supportPhone',
    placeholder: '+998935221776',
  },
  {
    key: 'salesPhone',
    id: 'sales-phone',
    labelKey: 'settings.platform.salesPhone',
    placeholder: '+998935221776',
  },
  {
    key: 'contactTelegram',
    id: 'contact-telegram',
    labelKey: 'settings.platform.contactTelegram',
    hintKey: 'settings.platform.contactTelegramHint',
    placeholder: '@Abbosbek_Ibragimof',
  },
  {
    key: 'contactTelegramChannel',
    id: 'contact-telegram-channel',
    labelKey: 'settings.platform.contactTelegramChannel',
    hintKey: 'settings.platform.contactTelegramChannelHint',
    placeholder: '@cleanet_uz',
  },
  {
    key: 'contactEmail',
    id: 'contact-email',
    labelKey: 'settings.platform.contactEmail',
    placeholder: 'abodeveloper2811@gmail.com',
    type: 'email',
  },
  {
    key: 'contactInstagram',
    id: 'contact-instagram',
    labelKey: 'settings.platform.contactInstagram',
    placeholder: '@cleanet.uz',
  },
  {
    key: 'contactWebsite',
    id: 'contact-website',
    labelKey: 'settings.platform.contactWebsite',
    placeholder: 'cleanet.uz',
  },
  {
    key: 'platformVersion',
    id: 'platform-version',
    labelKey: 'settings.platform.platformVersion',
    placeholder: '1.0.0',
  },
];

type ContactValues = Record<ContactKey, string>;

/** «Platforma» sahifasida ko'rinadigan aloqa ma'lumotlari. */
export function PlatformContactsTab() {
  const { t } = useTranslation();
  const { data: settings, isLoading } = usePlatformSettings(true);
  const updatePlatform = useUpdatePlatformSettings();
  const { value: values, patch, reset } = useServerDraft<ContactValues>({
    supportPhone: settings?.supportPhone ?? '',
    salesPhone: settings?.salesPhone ?? '',
    contactTelegram: settings?.contactTelegram ?? '',
    contactTelegramChannel: settings?.contactTelegramChannel ?? '',
    contactEmail: settings?.contactEmail ?? '',
    contactInstagram: settings?.contactInstagram ?? '',
    contactWebsite: settings?.contactWebsite ?? '',
    platformVersion: settings?.platformVersion ?? '',
  });

  if (isLoading || !settings) {
    return <LoadingState kind="data" />;
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await updatePlatform.mutateAsync(values);
    reset();
  };

  return (
    <Card>
      <SectionHeader
        icon={PhoneCall}
        title={t('settings.platform.contactsTitle')}
        description={t('settings.platform.contactsDescription')}
      />
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map((field) => (
              <div key={field.key} className="space-y-2">
                <label className="text-sm font-medium" htmlFor={field.id}>
                  {t(field.labelKey)}
                </label>
                <Input
                  id={field.id}
                  type={field.type}
                  placeholder={field.placeholder}
                  value={values[field.key]}
                  onChange={(e) => patch({ [field.key]: e.target.value })}
                />
                {field.hintKey && (
                  <p className="text-xs text-muted-foreground">
                    {t(field.hintKey)}
                  </p>
                )}
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {t('settings.platform.contactsHint')}
          </p>
          <Button type="submit" disabled={updatePlatform.isPending}>
            {updatePlatform.isPending
              ? t('common.actions.saving')
              : t('settings.platform.saveContacts')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
