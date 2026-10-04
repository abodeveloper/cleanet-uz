import { REWASH_CATEGORIES } from '@/modules/orders/rewash-categories';
import { useState } from 'react';
import { View } from 'react-native';
import { useOrderFormData, useRequestOnSiteRewash } from '@/modules/orders';
import type { OrderDetail } from '@/modules/orders';
import {
  Button,
  Callout,
  CheckboxRow,
  ImagePickerField,
  OptionList,
  Select,
  Sheet,
  Text,
  TextField,
} from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';

type Scope = 'all' | 'items';

/**
 * Joyida yuvishda qayta yuvish so'rovi — web `OnSiteRewashDialog` ning mobil
 * varianti.
 *
 * Sexdagi qayta yuvishdan farqi: buyum sexga qaytmaydi, yuvuvchi mijoznikiga
 * qayta boradi. Shuning uchun bu yerda yuvuvchi tanlanadi va so'rov butun
 * buyurtmaga yoki tanlangan buyumlarga beriladi.
 */
export function OnSiteRewashSheet({
  order,
  visible,
  onClose,
}: {
  order: OrderDetail;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const { data: formData } = useOrderFormData();
  const rewash = useRequestOnSiteRewash(order.id);

  const [scope, setScope] = useState<Scope>('all');
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [washerId, setWasherId] = useState(order.onSiteWasherId ?? '');
  const [category, setCategory] = useState('');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);

  const needsNote = category === 'other';
  const canSubmit =
    Boolean(washerId) &&
    Boolean(category) &&
    (!needsNote || note.trim().length > 0) &&
    (scope === 'all' || itemIds.length > 0);

  const toggleItem = (id: string) =>
    setItemIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('orderDetail.onSiteRewash.title')}
      subtitle={t('orderDetail.onSiteRewash.description')}
      scrollable
      footer={
        <Button
          label={t('orderDetail.onSiteRewash.submit')}
          size="lg"
          fullWidth
          haptic="medium"
          loading={rewash.isPending}
          disabled={!canSubmit}
          onPress={() =>
            rewash.mutate(
              {
                scope,
                itemIds: scope === 'items' ? itemIds : undefined,
                onSiteWasherId: washerId,
                category,
                note: note.trim() || undefined,
                photos: photos.length > 0 ? photos : undefined,
              },
              { onSuccess: onClose },
            )
          }
        />
      }
    >
      {/* Qayta yuvish uchun pul olinmaydi — xodim buni bilib turishi kerak. */}
      <Callout tone="info" title={t('orderDetail.onSiteRewash.noPayment')} />

      <View className="gap-2">
        <Text variant="label" tone="muted">
          {t('orderDetail.onSiteRewash.scopeLabel')}
        </Text>
        <OptionList<Scope>
          value={scope}
          onChange={setScope}
          options={[
            {
              value: 'all',
              label: t('orderDetail.onSiteRewash.scopeAll'),
              description: t('orderDetail.onSiteRewash.scopeAllHint'),
            },
            {
              value: 'items',
              label: t('orderDetail.onSiteRewash.scopeItems'),
              description: t('orderDetail.onSiteRewash.scopeItemsHint'),
            },
          ]}
        />
      </View>

      {scope === 'items' ? (
        <View className="gap-1">
          <Text variant="label" tone="muted">
            {t('orderDetail.onSiteRewash.selectItems')}
          </Text>
          {(order.items ?? []).map((item) => (
            <CheckboxRow
              key={item.id}
              label={`${item.shortId} · ${item.service?.name ?? item.serviceName ?? '—'}`}
              checked={itemIds.includes(item.id)}
              onToggle={() => toggleItem(item.id)}
            />
          ))}
        </View>
      ) : null}

      <Select
        label={t('createOrder.fields.onSiteWasher')}
        value={washerId}
        onChange={setWasherId}
        placeholder={t('orderDetail.onSiteRewash.washerPlaceholder')}
        options={(formData?.onSiteWashers ?? []).map((worker) => ({
          value: worker.id,
          label: worker.fullName,
        }))}
        searchable
        required
      />

      <Select
        label={t('tasks.rewashReturn.categoryLabel')}
        value={category}
        onChange={setCategory}
        options={REWASH_CATEGORIES.map((v) => ({ value: v, label: labels.rewashCategories[v] ?? v }))}
        required
      />

      <TextField
        label={t('tasks.rewashReturn.noteLabel')}
        placeholder={
          needsNote
            ? t('tasks.rewashReturn.noteRequiredPlaceholder')
            : t('tasks.rewashReturn.notePlaceholder')
        }
        value={note}
        onChangeText={setNote}
        multiline
        required={needsNote}
      />

      <ImagePickerField
        label={t('tasks.rewashReturn.photosLabel')}
        value={photos}
        onChange={setPhotos}
      />
    </Sheet>
  );
}
