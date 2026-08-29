import { Building2, ShieldCheck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  Button,
  Card,
  Divider,
  PhoneField,
  Screen,
  ScreenHeader,
  Text,
  TextField,
} from '~/components/ui';
import { ProfileImageField } from '~/features/settings/ProfileImageField';
import {
  useRemoveUserAvatar,
  useUpdateProfile,
  useUploadUserAvatar,
} from '~/features/settings/use-profile-settings';
import { useLabels, useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';
import { useCurrentUser } from '~/stores/auth-store';

/** Profil — rasm, ism, telefon. */
export default function ProfileSettingsScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const colors = useThemeColors();
  const user = useCurrentUser();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');

  const uploadAvatar = useUploadUserAvatar();
  const removeAvatar = useRemoveUserAvatar();
  const saveProfile = useUpdateProfile();

  useEffect(() => {
    setFullName(user?.fullName ?? '');
    setPhone(user?.phone ?? '');
  }, [user?.fullName, user?.phone]);

  const dirty =
    fullName.trim() !== (user?.fullName ?? '').trim() ||
    phone !== (user?.phone ?? '');

  return (
    <>
      <ScreenHeader
        title={t('settings.tabs.profile')}
        subtitle={t('settings.profile.description')}
      />

      <Screen
        footer={
          <Button
            label={t('common.actions.save')}
            size="lg"
            fullWidth
            haptic="success"
            loading={saveProfile.isPending}
            disabled={
              !dirty ||
              !fullName.trim() ||
              phone.length !== 13 ||
              saveProfile.isPending
            }
            onPress={() =>
              saveProfile.mutate({ fullName: fullName.trim(), phone })
            }
          />
        }
      >
        <Card>
          <ProfileImageField
            name={user?.fullName ?? '—'}
            imageUrl={user?.avatarUrl}
            hint={t('settings.profile.avatarHint')}
            uploading={uploadAvatar.isPending}
            removing={removeAvatar.isPending}
            onPick={(asset) => uploadAvatar.mutate(asset)}
            onRemove={() => removeAvatar.mutate()}
          />
        </Card>

        <Card>
          <View className="flex-row items-center justify-between gap-3 py-0.5">
            <View className="flex-row items-center gap-2">
              <ShieldCheck size={16} color={colors.mutedForeground} />
              <Text variant="body" tone="muted">
                {t('common.fields.role')}
              </Text>
            </View>
            <Text variant="bodyStrong">
              {labels.roles[user?.role ?? ''] ?? user?.role ?? '—'}
            </Text>
          </View>
          {user?.companyName ? (
            <>
              <Divider />
              <View className="flex-row items-center justify-between gap-3 py-0.5">
                <View className="flex-row items-center gap-2">
                  <Building2 size={16} color={colors.mutedForeground} />
                  <Text variant="body" tone="muted">
                    {t('common.fields.company')}
                  </Text>
                </View>
                <Text
                  variant="bodyStrong"
                  numberOfLines={2}
                  className="flex-1 text-right"
                >
                  {user.companyName}
                </Text>
              </View>
            </>
          ) : null}
        </Card>

        <Card>
          <TextField
            label={t('common.fields.fullNameLong')}
            value={fullName}
            onChangeText={setFullName}
            required
            autoCapitalize="words"
          />
          <PhoneField
            label={t('settings.profile.phoneLogin')}
            value={phone}
            onChangeValue={setPhone}
            required
          />
        </Card>
      </Screen>
    </>
  );
}
