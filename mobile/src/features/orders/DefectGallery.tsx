import { Image } from 'expo-image';
import { TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { mediaUrl } from '~/api/client';
import { Button, Sheet, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';

/**
 * Qator o‘ngidagi tugma: bosilsa nuqson galereyasi ochiladi.
 */
export function DefectGallery({
  photos,
  note,
}: {
  photos?: string[] | null;
  note?: string | null;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const pics = (photos ?? []).filter(Boolean);
  if (!pics.length && !note) return null;

  return (
    <>
      <Button
        label={t('orderDetail.defect.clickToView')}
        variant="secondary"
        size="sm"
        icon={TriangleAlert}
        onPress={() => setOpen(true)}
      />
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={t('orderDetail.defect.title')}
        scrollable
        snapPoints={['90%']}
      >
        <View className="gap-3">
          {note ? <Text variant="body">{note}</Text> : null}
          {pics.map((photo) => (
            <Image
              key={photo}
              source={{ uri: mediaUrl(photo) ?? undefined }}
              style={{ width: '100%', aspectRatio: 1, borderRadius: 12 }}
              contentFit="contain"
              transition={150}
            />
          ))}
        </View>
      </Sheet>
    </>
  );
}
