import * as Clipboard from 'expo-clipboard';
import { Copy, KeyRound, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import {
  useCreateCompany,
  useCreateCompanyAdmin,
  useResetCompanyAdminPassword,
} from '@/modules/companies';
import {
  Button,
  Card,
  NumberField,
  PasswordField,
  PhoneField,
  Sheet,
  StatRow,
  Text,
  TextField,
  appToast,
} from '~/components/ui';
import { useTranslation } from '~/i18n';

/**
 * Yangi korxona ochish. Rahbar ma'lumoti ixtiyoriy — kiritilmasa korxona
 * rahbarsiz yaratiladi (keyin «Rahbar tayinlash» orqali).
 *
 * Parol bo'sh qoldirilsa server vaqtinchalik parol yaratadi va uni BIR
 * MARTA qaytaradi — shuning uchun u ekranda nusxalash bilan ko'rsatiladi.
 */
export function CreateCompanySheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const create = useCreateCompany();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [trialDays, setTrialDays] = useState('14');
  const [adminFullName, setAdminFullName] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [credentials, setCredentials] = useState<{
    phone: string;
    password: string;
  } | null>(null);

  const reset = () => {
    setName('');
    setPhone('');
    setTrialDays('14');
    setAdminFullName('');
    setAdminPhone('');
    setAdminPassword('');
  };

  return (
    <Sheet
      visible={visible}
      onClose={() => {
        setCredentials(null);
        onClose();
      }}
      title={t('companies.actions.new')}
      subtitle={t('companies.createDialog.description')}
      scrollable
    >
      {credentials ? (
        <CredentialsCard credentials={credentials} />
      ) : (
        <>
          <TextField
            label={t('common.fields.companyName')}
            value={name}
            onChangeText={setName}
            required
          />
          <PhoneField
            label={t('common.fields.phone')}
            value={phone}
            onChangeValue={setPhone}
          />
          <NumberField
            label={t('companies.fields.trialPeriod')}
            hint={t('companies.createDialog.trialHint')}
            value={trialDays}
            onChangeValue={setTrialDays}
          />

          <Text variant="label" tone="muted" className="mt-2">
            {t('roles.company_admin')}
          </Text>
          <TextField
            label={t('companies.fields.adminName')}
            value={adminFullName}
            onChangeText={setAdminFullName}
          />
          <PhoneField
            label={t('companies.fields.adminPhone')}
            value={adminPhone}
            onChangeValue={setAdminPhone}
          />
          <PasswordField
            label={t('common.fields.password')}
            hint={t('companies.fields.adminPasswordHint')}
            value={adminPassword}
            onChangeText={setAdminPassword}
          />

          <Button
            label={t('common.actions.create')}
            size="lg"
            fullWidth
            haptic="success"
            loading={create.isPending}
            disabled={!name.trim() || adminPhone.length !== 13}
            onPress={() =>
              create.mutate(
                {
                  name: name.trim(),
                  phone,
                  trialDays,
                  // Demo belgisi web'da qo'yiladi (korxona sahifasida ham bor).
                  isDemo: false,
                  adminFullName: adminFullName.trim(),
                  adminPhone,
                  adminPassword,
                },
                {
                  onSuccess: (result) => {
                    reset();
                    if (result?.initialAdmin?.temporaryPassword) {
                      setCredentials({
                        phone: result.initialAdmin.phone,
                        password: result.initialAdmin.temporaryPassword,
                      });
                    } else {
                      onClose();
                    }
                  },
                },
              )
            }
          />
        </>
      )}
    </Sheet>
  );
}

/** Korxonaga rahbar tayinlash — rahbarsiz korxona ishlay olmaydi. */
export function AssignAdminSheet({
  companyId,
  visible,
  onClose,
}: {
  companyId: string;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const createAdmin = useCreateCompanyAdmin(companyId);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [credentials, setCredentials] = useState<{
    phone: string;
    password: string;
  } | null>(null);

  return (
    <Sheet
      visible={visible}
      onClose={() => {
        setCredentials(null);
        onClose();
      }}
      title={t('companies.admin.createTitle')}
      subtitle={t('companies.admin.createHint')}
      scrollable
    >
      {credentials ? (
        <CredentialsCard credentials={credentials} />
      ) : (
        <>
          <TextField
            label={t('common.fields.fullNameLong')}
            value={fullName}
            onChangeText={setFullName}
          />
          <PhoneField
            label={t('common.fields.phone')}
            value={phone}
            onChangeValue={setPhone}
            required
          />
          <PasswordField
            label={t('common.fields.password')}
            hint={t('companies.fields.adminPasswordHint')}
            value={password}
            onChangeText={setPassword}
          />
          <Button
            label={t('common.actions.create')}
            icon={UserPlus}
            size="lg"
            fullWidth
            haptic="success"
            loading={createAdmin.isPending}
            disabled={phone.length !== 13}
            onPress={() =>
              createAdmin.mutate(
                { fullName: fullName.trim(), phone, password },
                {
                  onSuccess: (result) => {
                    if (result?.temporaryPassword) {
                      setCredentials({
                        phone: result.phone,
                        password: result.temporaryPassword,
                      });
                    } else {
                      onClose();
                    }
                  },
                },
              )
            }
          />
        </>
      )}
    </Sheet>
  );
}

/** Rahbar parolini tiklash — korxona ichidan buni qilib bo'lmaydi. */
export function ResetAdminPasswordSheet({
  companyId,
  adminName,
  visible,
  onClose,
}: {
  companyId: string;
  adminName?: string;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const resetPassword = useResetCompanyAdminPassword(companyId);

  const [password, setPassword] = useState('');
  const [credentials, setCredentials] = useState<{
    phone: string;
    password: string;
  } | null>(null);

  return (
    <Sheet
      visible={visible}
      onClose={() => {
        setCredentials(null);
        setPassword('');
        onClose();
      }}
      title={t('companies.admin.resetTitle')}
      subtitle={t('companies.admin.resetHint', { name: adminName ?? '' })}
      scrollable
    >
      {credentials ? (
        <CredentialsCard credentials={credentials} />
      ) : (
        <>
          <PasswordField
            label={t('common.fields.password')}
            hint={t('companies.fields.adminPasswordHint')}
            value={password}
            onChangeText={setPassword}
          />
          <Button
            label={t('companies.admin.resetTitle')}
            icon={KeyRound}
            size="lg"
            fullWidth
            haptic="medium"
            loading={resetPassword.isPending}
            onPress={() =>
              resetPassword.mutate(password || undefined, {
                onSuccess: (result) => {
                  if (result?.temporaryPassword) {
                    setCredentials({
                      phone: result.phone,
                      password: result.temporaryPassword,
                    });
                  } else {
                    onClose();
                  }
                },
              })
            }
          />
        </>
      )}
    </Sheet>
  );
}

/**
 * Vaqtinchalik parol faqat bir marta ko'rsatiladi — ekran yopilgach uni
 * qayta olib bo'lmaydi, shuning uchun nusxalash tugmasi bilan.
 */
function CredentialsCard({
  credentials,
}: {
  credentials: { phone: string; password: string };
}) {
  const { t } = useTranslation();

  return (
    <Card tone="warning">
      <Text variant="subheading">{t('companies.admin.credentialsTitle')}</Text>
      <Text variant="caption" tone="muted">
        {t('companies.credentialsDialog.description')}
      </Text>
      <View className="mt-2">
        <StatRow label={t('common.fields.phone')} value={credentials.phone} />
        <StatRow
          label={t('common.fields.password')}
          value={credentials.password}
        />
      </View>
      <Button
        label={t('common.actions.copy')}
        icon={Copy}
        variant="outline"
        onPress={() => {
          void Clipboard.setStringAsync(
            `${credentials.phone} / ${credentials.password}`,
          );
          appToast.success('common.actions.copy');
        }}
      />
    </Card>
  );
}
