import { Camera, ImagePlus, Trash2 } from 'lucide-react-native';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Avatar, Button, Text, appToast } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { pickFromCamera, pickFromLibrary } from '~/lib/pick-image';
import type { LocalImageAsset } from '~/lib/upload-form-data';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * Rasm maydoni — ixcham qator (avatar chapda, matn o'ngda) + pastida
 * ikkita tugma. Markazga yig'ilgan «bachkana» layout o'rniga.
 */
export function ProfileImageField({
  name,
  imageUrl,
  hint,
  title,
  uploadLabel,
  removeLabel,
  uploading,
  removing,
  onPick,
  onRemove,
}: {
  name: string;
  imageUrl?: string | null;
  hint: string;
  title?: string;
  uploadLabel?: string;
  removeLabel?: string;
  uploading?: boolean;
  removing?: boolean;
  onPick: (asset: LocalImageAsset) => void;
  onRemove?: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const busy = Boolean(uploading || removing);

  const pick = async (source: 'library' | 'camera') => {
    try {
      const asset =
        source === 'camera' ? await pickFromCamera() : await pickFromLibrary();
      if (asset) onPick(asset);
    } catch {
      appToast.error(t('mobile.camera.permissionHint'));
    }
  };

  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-3.5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={uploadLabel ?? t('settings.profile.avatarUpload')}
          onPress={() => void pick('library')}
          disabled={busy}
          className="relative active:opacity-70"
        >
          <Avatar name={name} url={imageUrl} size={64} />
          <View className="absolute -bottom-0.5 -right-0.5 h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-primary">
            {uploading ? (
              <ActivityIndicator
                size="small"
                color={colors.primaryForeground}
              />
            ) : (
              <Camera size={12} color={colors.primaryForeground} />
            )}
          </View>
        </Pressable>
        <View className="min-w-0 flex-1 gap-0.5">
          <Text variant="bodyStrong" numberOfLines={1}>
            {title ?? t('settings.profile.avatar')}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={3}>
            {hint}
          </Text>
        </View>
      </View>

      <View className="flex-row gap-2">
        <Button
          label={
            uploading
              ? t('settings.profile.avatarUploading')
              : (uploadLabel ?? t('common.imageUpload.upload'))
          }
          icon={ImagePlus}
          variant="outline"
          size="sm"
          className="flex-1"
          loading={uploading}
          disabled={busy}
          onPress={() => void pick('library')}
        />
        <Button
          label={t('itemWorkflow.takeEvidence')}
          icon={Camera}
          variant="outline"
          size="sm"
          className="flex-1"
          loading={uploading}
          disabled={busy}
          onPress={() => void pick('camera')}
        />
      </View>

      {imageUrl && onRemove ? (
        <Button
          label={
            removing
              ? t('settings.profile.avatarRemoving')
              : (removeLabel ?? t('settings.profile.avatarRemove'))
          }
          icon={Trash2}
          variant="ghost"
          size="sm"
          fullWidth
          loading={removing}
          disabled={busy}
          onPress={onRemove}
        />
      ) : null}
    </View>
  );
}
