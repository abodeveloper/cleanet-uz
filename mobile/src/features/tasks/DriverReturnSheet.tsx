import { REWASH_CATEGORIES } from '@/modules/orders/rewash-categories';
import {
  Archive,
  Check,
  CircleHelp,
  RefreshCw,
  Truck,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { DriverTask } from '@/modules/orders';
import { useReturnItemsForRewash, useReturnToStorage } from '@/modules/orders';
import { canSubmitRewash } from '~/lib/rewash-submit';
import { cn } from '~/lib/utils';
import {
  Button,
  CheckboxRow,
  DatetimeField,
  Divider,
  ImagePickerField,
  Select,
  Sheet,
  Text,
  TextField,
} from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * `null` — HALI TANLANMAGAN, `'unknown'` — «bilmayman, rahbar hal
 * qilsin». Ikkalasi bitta qiymat bo'lganda «Bilmayman» ni tanlab
 * bo'lmasdi: u tanlangandek ko'rinardi, tugma esa o'chiq turaverardi.
 */
type Disposition = 'rewash' | 'storage' | 'reschedule' | 'unknown';

const DISPOSITIONS: {
  value: Disposition;
  icon: typeof Archive;
}[] = [
  { value: 'rewash', icon: RefreshCw },
  { value: 'storage', icon: Archive },
  { value: 'reschedule', icon: Truck },
  { value: 'unknown', icon: CircleHelp },
];

/**
 * Mijoz buyurtmani qabul qilmadi — nima bo'lishini haydovchi shu yerda
 * hal qiladi. Kartalar web qabul/qaytarish oynasi bilan bir xil shakl:
 * ikonka o'rami, tanlanganda ✓, ochilgan maydonlar kartaning ICHIDA.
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
  const colors = useThemeColors();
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
      <View className="gap-2">
        {DISPOSITIONS.map(({ value, icon: Icon }) => {
          const selected = disposition === value;
          return (
            <View
              key={value}
              className={cn(
                'overflow-hidden rounded-2xl border',
                selected
                  ? 'border-primary/70 bg-primary/5'
                  : 'border-border/70 bg-card',
              )}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setDisposition(value);
                }}
                className="min-h-14 flex-row items-start gap-3 px-3 py-3 active:opacity-90"
              >
                <View
                  className={cn(
                    'mt-0.5 h-8 w-8 items-center justify-center rounded-lg',
                    selected ? 'bg-primary' : 'bg-muted',
                  )}
                >
                  <Icon
                    size={17}
                    color={
                      selected ? colors.primaryForeground : colors.mutedForeground
                    }
                  />
                </View>
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text variant="bodyStrong">
                    {t(`tasks.intake.disposition.${value}.label`)}
                  </Text>
                  <Text variant="caption" tone="muted" className="leading-4">
                    {t(`tasks.intake.disposition.${value}.hint`)}
                  </Text>
                </View>
                {selected ? (
                  <Check size={18} color={colors.primary} />
                ) : null}
              </Pressable>

              {selected && value === 'rewash' ? (
                <View className="gap-3 border-t border-primary/20 px-3 pb-3 pt-3">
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
                    options={REWASH_CATEGORIES.map((v) => ({ value: v, label: labels.rewashCategories[v] ?? v }))}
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
                </View>
              ) : null}

              {selected && value === 'storage' ? (
                <View className="gap-3 border-t border-primary/20 px-3 pb-3 pt-3">
                  <TextField
                    label={t('tasks.warehouse.returnNoteLabel')}
                    placeholder={t('tasks.warehouse.reasonPlaceholder')}
                    value={note}
                    onChangeText={setNote}
                    multiline
                  />
                  <DatetimeField
                    label={t('tasks.warehouse.expectedLabel')}
                    value={expectedAt}
                    onChange={setExpectedAt}
                  />
                </View>
              ) : null}

              {selected &&
              (value === 'reschedule' || value === 'unknown') ? (
                <View className="border-t border-primary/20 px-3 pb-3 pt-3">
                  <TextField
                    label={t('tasks.warehouse.returnNoteLabel')}
                    placeholder={t('tasks.warehouse.returnNotePlaceholder')}
                    value={note}
                    onChangeText={setNote}
                    multiline
                  />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}
