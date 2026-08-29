import * as ImagePicker from 'expo-image-picker';
import type { LocalImageAsset } from '~/lib/upload-form-data';

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  quality: 0.7,
  // allowsEditing ba'zi Android qurilmalarda pickerni yopib yuboradi —
  // shuning uchun o'chirilgan.
  preferredAssetRepresentationMode:
    ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

async function launchPicker(
  source: 'camera' | 'library',
): Promise<ImagePicker.ImagePickerAsset | null> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!permission.granted) {
    throw new Error('Ruxsat berilmadi');
  }

  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(PICKER_OPTIONS)
      : await ImagePicker.launchImageLibraryAsync({
          ...PICKER_OPTIONS,
          mediaTypes: ['images'],
        });

  if (result.canceled || !result.assets[0]) return null;
  return result.assets[0];
}

function toAsset(
  asset: ImagePicker.ImagePickerAsset,
): LocalImageAsset {
  return {
    uri: asset.uri,
    mimeType: asset.mimeType,
    fileName: asset.fileName,
    fileSize: asset.fileSize,
  };
}

/** Galereyadan rasm — ActionSheet/Alert yo'q, darhol ochiladi. */
export async function pickFromLibrary(): Promise<LocalImageAsset | null> {
  const asset = await launchPicker('library');
  return asset ? toAsset(asset) : null;
}

/** Kameradan rasm. */
export async function pickFromCamera(): Promise<LocalImageAsset | null> {
  const asset = await launchPicker('camera');
  return asset ? toAsset(asset) : null;
}

/** @deprecated — o'rniga pickFromLibrary / pickFromCamera */
export async function pickImageAsset(_labels: {
  title: string;
  camera: string;
  library: string;
  cancel: string;
}): Promise<LocalImageAsset | null> {
  return pickFromLibrary();
}
