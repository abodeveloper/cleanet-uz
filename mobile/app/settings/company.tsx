import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  CardHeader,
  PhoneField,
  Screen,
  ScreenHeader,
  SkeletonList,
  Text,
  TextField,
} from '~/components/ui';
import { ProfileImageField } from '~/features/settings/ProfileImageField';
import {
  useRemoveCompanyLogo,
  useUploadCompanyLogo,
} from '~/features/settings/use-company-logo';
import { useCompanySettings } from '~/features/settings/use-company-settings';
import { useFormatDate, useTranslation } from '~/i18n';

/** Korxona profili — logo, nom, telefonlar, manzil. */
export default function CompanySettingsScreen() {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { company, values, isLoading, isSaving, save, refetch, isRefetching } =
    useCompanySettings();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [address, setAddress] = useState('');

  const uploadLogo = useUploadCompanyLogo(() => void refetch());
  const removeLogo = useRemoveCompanyLogo(() => void refetch());

  useEffect(() => {
    if (!values) return;
    setName(values.name);
    setPhone(values.phone);
    setCustomerPhone(values.customerPhone);
    setAddress(values.address ?? '');
  }, [
    values?.name,
    values?.phone,
    values?.customerPhone,
    values?.address,
  ]);

  const dirty =
    Boolean(values) &&
    (name.trim() !== (values?.name ?? '').trim() ||
      phone !== (values?.phone ?? '') ||
      customerPhone !== (values?.customerPhone ?? '') ||
      address.trim() !== (values?.address ?? '').trim());

  return (
    <>
      <ScreenHeader
        title={t('settings.company.profileTitle')}
        subtitle={t('settings.company.profileDescription')}
      />

      <Screen
        onRefresh={() => void refetch()}
        refreshing={isRefetching}
        footer={
          <Button
            label={t('settings.company.submit')}
            size="lg"
            fullWidth
            haptic="success"
            loading={isSaving}
            disabled={!values || !name.trim() || !dirty || isSaving}
            onPress={() =>
              save({
                name: name.trim(),
                phone,
                customerPhone,
                address: address.trim(),
              })
            }
          />
        }
      >
        {isLoading ? (
          <SkeletonList count={2} />
        ) : (
          <>
            <Card>
              <ProfileImageField
                name={(company?.name ?? name) || '—'}
                imageUrl={company?.logoUrl}
                title={t('settings.company.logo')}
                hint={t('settings.company.logoHint')}
                uploadLabel={t('settings.company.logoUpload')}
                removeLabel={t('settings.company.logoRemove')}
                uploading={uploadLogo.isPending}
                removing={removeLogo.isPending}
                onPick={(asset) => uploadLogo.mutate(asset)}
                onRemove={() => removeLogo.mutate()}
              />
              {company?.createdAt ? (
                <Text variant="caption" tone="muted">
                  {t('settings.company.registeredAt')}:{' '}
                  {formatDate(company.createdAt)}
                </Text>
              ) : null}
            </Card>

            <Card>
              <TextField
                label={t('common.fields.companyName')}
                value={name}
                onChangeText={setName}
                required
              />
              <PhoneField
                label={t('settings.company.phone')}
                value={phone}
                onChangeValue={setPhone}
                hint={t('settings.company.phoneHint')}
              />
            </Card>

            {/* Mijoz ko'radigan aloqa — web'dagi alohida karta bilan bir xil.
                Qo'shimcha raqam va ijtimoiy tarmoqlar web'da kiritiladi. */}
            <Card>
              <CardHeader
                title={t('settings.company.contactLinks.title')}
                subtitle={t('settings.company.contactLinks.description')}
              />
              <PhoneField
                label={t('settings.company.customerPhone')}
                value={customerPhone}
                onChangeValue={setCustomerPhone}
                hint={t('settings.company.customerPhoneHint')}
              />
              <TextField
                label={t('settings.company.address')}
                value={address}
                onChangeText={setAddress}
                multiline
              />
            </Card>
          </>
        )}
      </Screen>
    </>
  );
}
