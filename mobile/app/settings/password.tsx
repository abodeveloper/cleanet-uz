import { KeyRound } from 'lucide-react-native';
import { useState } from 'react';
import {
  Button,
  Card,
  CardHeader,
  PasswordField,
  Screen,
  ScreenHeader,
} from '~/components/ui';
import { useChangePassword } from '~/features/settings/use-profile-settings';
import { useTranslation } from '~/i18n';

/** Parolni o'zgartirish. */
export default function PasswordSettingsScreen() {
  const { t } = useTranslation();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const changePassword = useChangePassword();

  const passwordMismatch =
    Boolean(confirmPassword) && confirmPassword !== newPassword;
  const canSave =
    currentPassword.length > 0 &&
    newPassword.length >= 6 &&
    newPassword === confirmPassword &&
    newPassword !== currentPassword;

  return (
    <>
      <ScreenHeader
        title={t('settings.tabs.password')}
        subtitle={t('settings.password.description')}
      />

      <Screen
        footer={
          <Button
            label={t('settings.password.submit')}
            size="lg"
            fullWidth
            haptic="success"
            loading={changePassword.isPending}
            disabled={!canSave}
            onPress={() =>
              changePassword.mutate(
                { currentPassword, newPassword, confirmPassword },
                {
                  onSuccess: () => {
                    setCurrentPassword('');
                    setNewPassword('');
                    setConfirmPassword('');
                  },
                },
              )
            }
          />
        }
      >
        <Card>
          <CardHeader
            icon={KeyRound}
            title={t('settings.password.title')}
            subtitle={t('settings.password.description')}
          />
          <PasswordField
            label={t('settings.password.current')}
            value={currentPassword}
            onChangeText={setCurrentPassword}
            required
            autoFocus
          />
          <PasswordField
            label={t('settings.password.new')}
            value={newPassword}
            onChangeText={setNewPassword}
            hint={t('common.validation.passwordMinLength')}
            required
          />
          <PasswordField
            label={t('settings.password.confirm')}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            error={
              passwordMismatch
                ? t('login.form.forgotPasswordMismatch')
                : undefined
            }
            required
          />
        </Card>
      </Screen>
    </>
  );
}
