import { Archive, RefreshCw, Truck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { DriverTask } from '@/modules/orders';
import { useReturnItemsForRewash, useReturnToStorage } from '@/modules/orders';
import { canSubmitRewash } from '~/lib/rewash-submit';
import {
  Button,
  CheckboxRow,
  DatetimeField,
  Divider,
  ImagePickerField,
  ListRow,
  Select,
  Sheet,
  Text,
  TextField,
} from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';

/**
 * `null` — HALI TANLANMAGAN, `'unknown'` — «bilmayman, rahbar hal
 * qilsin». Ikkalasi bitta qiymat bo'lganda «Bilmayman» ni tanlab
 * bo'lmasdi: u tanlangandek ko'rinardi, tugma esa o'chiq turaverardi.
 */
type Disposition = 'rewash' | 'storage' | 'reschedule' | 'unknown';

const DISPOSITIONS: { value: Disposition; icon: typeof Archive | null }[] = [
  { value: 'rewash', icon: RefreshCw },
  { value: 'storage', icon: Archive },
  { value: 'reschedule', icon: Truck },
  { value: 'unknown', icon: null },
];

/**
 * Mijoz buyurtmani qabul qilmadi — nima bo'lishini haydovchi shu yerda
 * hal qiladi: qayta yuvish, omborga qo'yish, boshqa kunga ko'chirish yoki
 * sababi noma'lum. Bu yo'l mobilda umuman yo'q edi va haydovchi
 * yetkazolmagan buyurtma bilan qolib ketardi.
 */
export function DriverReturnSheet({
  task,
  visible,
  onClose,
}: {
  task: DriverTask;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const returnToStorage = useReturnToStorage();
  const returnForRewash = useReturnItemsForRewash();

  const [disposition, setDisposition] = useState<Disposition | null>(null);
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [category, setCategory] = useState('');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [expectedAt, setExpectedAt] = useState('');

  useEffect(() => {
    if (!visible) return;
    setDisposition(null);
    setItemIds([]);
    setCategory('');
    setNote('');
    setPhotos([]);
    setExpectedAt('');
  }, [visible]);

  const isRewash = disposition === 'rewash';
  const rewashOk = canSubmitRewash(category as never, note);
  const disabled =
    !disposition ||
    (isRewash && (itemIds.length === 0 || !rewashOk)) ||
    returnToStorage.isPending ||
    returnForRewash.isPending;

  const submit = () => {
    const done = { onSuccess: onClose };
    if (isRewash) {
      returnForRewash.mutate(
        {
          orderId: task.id,
          itemIds,
          category,
          note: note.trim() || undefined,
          photos: photos.length > 0 ? photos : undefined,
        },
        done,
      );
      return;
    }
    returnToStorage.mutate(
      {
        orderId: task.id,
        // «Bilmayman» — serverga taqdir yuborilmaydi: qabulda rahbar
        // tanlaydi (backend uni YO'Q deb kutadi).
        disposition:
          disposition && disposition !== 'unknown'
            ? (disposition as 'storage' | 'reschedule')
            : undefined,
        note: note.trim() || undefined,
        expectedRetrievalAt:
          disposition === 'storage' ? expectedAt || undefined : undefined,
      },
      done,
    );
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('tasks.driver.returnDialogTitle')}
      subtitle={t('tasks.driver.returnDispositionHint')}
      scrollable
      footer={
        <Button
          label={t('tasks.driver.returnSubmit')}
          size="lg"
          fullWidth
          haptic="medium"
          loading={returnToStorage.isPending || returnForRewash.isPending}
          disabled={disabled}
          onPress={submit}
        />
      }
    >
      <View className="overflow-hidden rounded-xl border border-border">
        {DISPOSITIONS.map(({ value, icon }, index) => {
          const key = value;
          return (
            <View key={key}>
              {index > 0 ? <Divider /> : null}
              <ListRow
                icon={icon ?? undefined}
                iconTone={disposition === value ? 'primary' : 'muted'}
                title={t(`tasks.intake.disposition.${key}.label`)}
                subtitle={t(`tasks.intake.disposition.${key}.hint`)}
                selected={disposition === value}
                showChevron={false}
                onPress={() => setDisposition(value)}
              />
            </View>
          );
        })}
      </View>

      {isRewash ? (
        <>
          <Text variant="label" tone="muted">
            {t('tasks.rewashReturn.selectItems')}
          </Text>
          <View className="overflow-hidden rounded-xl border border-border">
            {(task.items ?? []).map((item, index) => (
              <View key={item.id}>
                {index > 0 ? <Divider /> : null}
                <CheckboxRow
                  label={`${item.shortId} · ${item.serviceName ?? '—'}`}
                  checked={itemIds.includes(item.id)}
                  onToggle={() =>
                    setItemIds((prev) =>
                      prev.includes(item.id)
                        ? prev.filter((id) => id !== item.id)
                        : [...prev, item.id],
                    )
                  }
                />
              </View>
            ))}
          </View>

          <Select
            label={t('tasks.rewashReturn.categoryLabel')}
            value={category}
            onChange={setCategory}
            options={Object.entries(labels.rewashCategories).map(
              ([value, label]) => ({ value, label }),
            )}
          />
          <TextField
            label={t('tasks.rewashReturn.noteLabel')}
            placeholder={
              category === 'other'
                ? t('tasks.rewashReturn.noteRequiredPlaceholder')
                : t('tasks.rewashReturn.notePlaceholder')
            }
            value={note}
            onChangeText={setNote}
            multiline
            required={category === 'other'}
          />
          <ImagePickerField
            label={t('tasks.rewashReturn.photosLabel')}
            value={photos}
            onChange={setPhotos}
          />
        </>
      ) : (
        <TextField
          label={t('tasks.warehouse.returnNoteLabel')}
          placeholder={
            disposition === 'storage'
              ? t('tasks.warehouse.reasonPlaceholder')
              : t('tasks.warehouse.returnNotePlaceholder')
          }
          value={note}
          onChangeText={setNote}
          multiline
        />
      )}

      {disposition === 'storage' ? (
        <DatetimeField
          label={t('tasks.warehouse.expectedLabel')}
          value={expectedAt}
          onChange={setExpectedAt}
        />
      ) : null}
    </Sheet>
  );
}
