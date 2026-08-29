import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Camera, ImagePlus, X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { mediaUrl } from '~/api/client';
import { useTranslation } from '~/i18n';
import {
  appendLocalImage,
  postMultipart,
} from '~/lib/upload-form-data';
import { useThemeColors } from '~/theme/ThemeProvider';
import { Button } from './Button';
import { Field } from './Input';
import { Text } from './Text';
import { appToast } from './Toast';

/** Serverdagi cheklov bilan bir xil (uploads.controller.ts). */
const MAX_BYTES = 5 * 1024 * 1024;

async function uploadAsset(
  asset: ImagePicker.ImagePickerAsset,
): Promise<string> {
  const formData = new FormData();
  appendLocalImage(
    formData,
    'file',
    {
      uri: asset.uri,
      mimeType: asset.mimeType,
      fileName: asset.fileName,
      fileSize: asset.fileSize,
    },
    `evidence-${Date.now()}`,
  );
  const data = await postMultipart<{ url: string }>(
    '/uploads/evidence',
    formData,
  );
  return data.url;
}

/**
 * Dalil rasmlari: kameradan olish yoki galereyadan tanlash.
 *
 * Rasm darhol serverga yuklanadi va tashqariga URL qaytadi — shunda forma
 * yuborilmay qolsa ham fayl yo'qolmaydi, va katta faylni forma bilan birga
 * kutib turish shart bo'lmaydi. Sifat 0.7 ga siqiladi: uyali internetda
 * to'liq o'lchamli rasm bir necha daqiqa ketadi.
 */
export function ImagePickerField({
  label,
  hint,
  value,
  onChange,
  max = 5,
}: {
  label?: string;
  hint?: string;
  value: string[];
  onChange: (urls: string[]) => void;
  max?: number;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [uploading, setUploading] = useState(false);

  const pick = async (source: 'camera' | 'library') => {
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      appToast.error(t('mobile.camera.permissionHint'));
      return;
    }

    const pickerOptions: ImagePicker.ImagePickerOptions = {
      quality: 0.7,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    };

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(pickerOptions)
        : await ImagePicker.launchImageLibraryAsync({
            ...pickerOptions,
            mediaTypes: ['images'],
          });

    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;

    if (asset.fileSize && asset.fileSize > MAX_BYTES) {
      appToast.error(t('common.imageUpload.hint'));
      return;
    }

    setUploading(true);
    try {
      const url = await uploadAsset(asset);
      onChange([...value, url].slice(0, max));
    } catch (error) {
      appToast.fromError(error);
    } finally {
      setUploading(false);
    }
  };

  return (
    <Field label={label} hint={hint}>
      {value.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row gap-2 pb-2">
            {value.map((url) => (
              <View key={url}>
                <Image
                  source={{ uri: mediaUrl(url) ?? undefined }}
                  style={{ width: 88, height: 88, borderRadius: 12 }}
                  contentFit="cover"
                  transition={150}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('common.imageUpload.remove')}
                  hitSlop={8}
                  onPress={() => onChange(value.filter((x) => x !== url))}
                  className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-destructive"
                >
                  <X size={14} color={colors.destructiveForeground} />
                </Pressable>
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}

      {uploading ? (
        <View className="h-12 flex-row items-center gap-2">
          <ActivityIndicator color={colors.primary} />
          <Text variant="caption" tone="muted">
            {t('common.imageUpload.uploading')}
          </Text>
        </View>
      ) : value.length < max ? (
        <View className="flex-row gap-2">
          <Button
            label={t('itemWorkflow.takeEvidence')}
            icon={Camera}
            variant="outline"
            size="sm"
            className="flex-1"
            onPress={() => void pick('camera')}
          />
          <Button
            label={t('common.imageUpload.upload')}
            icon={ImagePlus}
            variant="outline"
            size="sm"
            className="flex-1"
            onPress={() => void pick('library')}
          />
        </View>
      ) : null}
    </Field>
  );
}
