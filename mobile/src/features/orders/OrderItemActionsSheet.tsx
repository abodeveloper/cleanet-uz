import { REWASH_CATEGORIES } from '@/modules/orders/rewash-categories';
import { RackPicker } from './SlotPicker';
import {
  PackageCheck,
  Pencil,
  RefreshCw,
  TriangleAlert,
  Trash2,
  Users,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { OrderDetail, OrderItem } from '@/modules/orders';
import {
  useCorrectOrderItem,
  useDeleteOrderItem,
  useOrderFormData,
  useRewashItem,
} from '@/modules/orders';
import {
  Button,
  ConfirmSheet,
  Divider,
  ImagePickerField,
  ListRow,
  NumberField,
  Select,
  Sheet,
  TextField,
} from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';
import { WasherManagerSheet } from '~/features/tasks/WasherManagerSheet';
import { toNumberValue } from '~/lib/format';
import { resolveOrderItemActions } from '~/lib/order-actions';
import {
  canAccessOperationsBoards,
  canEditOrderDetails,
} from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';
import { useCompanyFieldRules } from '@/modules/companies/hooks/useCompanyBranding';
import { COMPANY_FIELDS, isFieldVisible } from '~/lib/field-rules';

type Action = null | 'correct' | 'defect' | 'rack' | 'rewash' | 'delete' | 'washers' | 'packagers';

/**
 * Buyum ustidagi amallar (rahbar/operator): o'lcham/narx, nuqson, javon
 * alohida — bitta forma hammasi aralashmasin.
 *
 * Tuzatish alohida hodisa sifatida jurnalga tushadi — shuning uchun izoh
 * maydoni bor: nizoda «nimadan nimaga» savoliga javob beradi.
 */
/** Tuzatish uchun yetarli maydonlar — buyurtma buyumi ham, vazifa buyumi ham. */
export interface CorrectableItem {
  id: string;
  shortId: string;
  unitType?: string | null;
  quantity?: number | null;
  width?: string | null;
  length?: string | null;
  unitPrice?: string | null;
  rackNumber?: string | null;
  service?: { unitType?: string } | null;
}

export function OrderItemActionsSheet({
  order,
  orderId,
  item,
  visible,
  onClose,
}: {
  /** Shartlar buyurtma holatiga bog'liq — yopilganini tahrirlab bo'lmaydi. */
  order: OrderDetail;
  orderId: string;
  item: OrderItem | null;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const role = useCurrentRole();
  const [action, setAction] = useState<Action>(null);
  const { data: formData } = useOrderFormData();
  const fieldRules = useCompanyFieldRules();
  const isOnSite = order.fulfillmentMode === 'on_site';
  const rackVisible =
    !isOnSite && isFieldVisible(COMPANY_FIELDS.PACKAGING_RACK, fieldRules);

  /*
   * Amallar buyurtma va buyum bosqichiga bog'liq — shartlar web bilan
   * ulashilgan (`modules/orders/order-actions.ts`). Javon faqat qadoqlashdan;
   * o'lcham/nuqson erta ochiq, yakunlangan/yo'qolgan/bekor da yopiq.
   */
  const itemActions = resolveOrderItemActions(
    order,
    { itemStatus: item?.itemStatus ?? '' },
    {
      canEditDetails: canEditOrderDetails(role),
      canManageFlow: canAccessOperationsBoards(role),
    },
  );

  const close = () => {
    setAction(null);
    onClose();
  };

  if (!item) return null;

  return (
    <>
      <WasherManagerSheet
        visible={action === 'washers'}
        onClose={close}
        itemId={item.id}
        shortId={item.shortId}
        kind="washer"
        members={item.washers ?? []}
        options={formData?.washers ?? []}
      />

      <WasherManagerSheet
        visible={action === 'packagers'}
        onClose={close}
        itemId={item.id}
        shortId={item.shortId}
        kind="packager"
        members={item.packagers ?? []}
        options={formData?.packagers ?? []}
      />

      <Sheet
        visible={visible && action === null}
        onClose={onClose}
        title={item.shortId}
        subtitle={item.serviceName ?? item.service?.name}
      >
        <View className="overflow-hidden rounded-xl border border-border">
          {itemActions.edit ? (
            <>
              <ListRow
                icon={Pencil}
                title={t('orderDetail.correction.editItem')}
                subtitle={t('orderDetail.correction.itemDescription')}
                onPress={() => setAction('correct')}
              />
              <Divider inset />
            </>
          ) : null}
          {itemActions.defect ? (
            <>
              <ListRow
                icon={TriangleAlert}
                title={t('orderDetail.correction.defectTitle')}
                subtitle={t('orderDetail.correction.defectEditDescription')}
                onPress={() => setAction('defect')}
              />
              <Divider inset />
            </>
          ) : null}
          {itemActions.rack && rackVisible ? (
            <>
              <ListRow
                icon={PackageCheck}
                title={t('orderDetail.correction.editRack')}
                subtitle={t('orderDetail.correction.rackDescription')}
                onPress={() => setAction('rack')}
              />
              <Divider inset />
            </>
          ) : null}

          {/* Jamoa va ulushlar — ish haqi shundan hisoblanadi. Faqat o'z
              bosqichida: yuvuvchilar yuvishda, qadoqlovchilar qadoqlashda. */}
          {itemActions.manageWashers ? (
            <>
              <ListRow
                icon={Users}
                iconTone="primary"
                title={t('tasks.washers.edit')}
                subtitle={t('tasks.washers.editDesc')}
                onPress={() => setAction('washers')}
              />
              <Divider inset />
            </>
          ) : null}

          {itemActions.managePackagers ? (
            <>
              <ListRow
                icon={PackageCheck}
                iconTone="primary"
                title={t('tasks.packagers.edit')}
                subtitle={t('tasks.packagers.editDesc')}
                onPress={() => setAction('packagers')}
              />
              <Divider inset />
            </>
          ) : null}

          {itemActions.rewash ? (
            <>
              <ListRow
                icon={RefreshCw}
                iconTone="warning"
                title={t('tasks.actions.rewash')}
                subtitle={t('tasks.confirm.rewashDesc')}
                onPress={() => setAction('rewash')}
              />
              <Divider inset />
            </>
          ) : null}

          {itemActions.remove ? (
            <ListRow
              icon={Trash2}
              iconTone="destructive"
              title={t('orderDetail.correction.deleteItem')}
              destructive
              onPress={() => setAction('delete')}
            />
          ) : null}
        </View>
      </Sheet>

      <CorrectSheet
        orderId={orderId}
        item={item}
        visible={action === 'correct'}
        onClose={close}
      />
      <DefectSheet
        orderId={orderId}
        item={item}
        visible={action === 'defect'}
        onClose={close}
      />
      <RackSheet
        orderId={orderId}
        item={item}
        visible={action === 'rack'}
        onClose={close}
      />
      <RewashSheet item={item} visible={action === 'rewash'} onClose={close} />
      <DeleteConfirm
        orderId={orderId}
        item={item}
        visible={action === 'delete'}
        onClose={close}
      />
    </>
  );
}

/**
 * Buyum o'lchami/narxini tuzatish. Buyurtma tafsilotidan ham, joyida
 * yuvish kartasidan ham ochiladi — shuning uchun eksport qilinadi.
 */
export function CorrectSheet({
  orderId,
  item,
  visible,
  onClose,
}: {
  orderId: string;
  item: CorrectableItem;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const correct = useCorrectOrderItem(orderId);

  const [width, setWidth] = useState('');
  const [length, setLength] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!visible) return;
    setWidth(item.width ?? '');
    setLength(item.length ?? '');
    setQuantity(String(item.quantity ?? 1));
    setUnitPrice(item.unitPrice ?? '');
    setNote('');
  }, [visible, item]);

  const isArea = (item.unitType ?? item.service?.unitType) === 'sq_meter';

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('orderDetail.correction.editItem')}
      subtitle={t('orderDetail.correction.itemDescription')}
      scrollable
    >
      {isArea ? (
        <View className="flex-row gap-3">
          <NumberField
            containerClassName="flex-1"
            label={t('createOrder.fields.width')}
            value={width}
            onChangeValue={setWidth}
            suffixLabel="m"
          />
          <NumberField
            containerClassName="flex-1"
            label={t('createOrder.fields.length')}
            value={length}
            onChangeValue={setLength}
            suffixLabel="m"
          />
        </View>
      ) : (
        <NumberField
          label={t('createOrder.fields.quantity')}
          value={quantity}
          onChangeValue={setQuantity}
        />
      )}

      <NumberField
        label={t('common.fields.price')}
        value={unitPrice}
        onChangeValue={setUnitPrice}
      />
      <TextField
        label={t('orderDetail.correction.reason')}
        placeholder={t('orderDetail.correction.reasonPlaceholder')}
        value={note}
        onChangeText={setNote}
        multiline
      />

      <Button
        label={t('orderDetail.correction.submit')}
        size="lg"
        fullWidth
        haptic="success"
        loading={correct.isPending}
        onPress={() =>
          correct.mutate(
            {
              itemId: item.id,
              width: isArea ? (toNumberValue(width) ?? undefined) : undefined,
              length: isArea ? (toNumberValue(length) ?? undefined) : undefined,
              quantity: !isArea
                ? (toNumberValue(quantity) ?? undefined)
                : undefined,
              unitPrice: toNumberValue(unitPrice) ?? undefined,
              note: note.trim() || undefined,
            },
            { onSuccess: onClose },
          )
        }
      />
    </Sheet>
  );
}

function DefectSheet({
  orderId,
  item,
  visible,
  onClose,
}: {
  orderId: string;
  item: OrderItem;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const correct = useCorrectOrderItem(orderId);
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);

  useEffect(() => {
    if (!visible) return;
    setNote(item.defectNote ?? '');
    setPhotos(item.defectPhotos ?? []);
  }, [visible, item]);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('orderDetail.correction.defectTitle')}
      subtitle={t('orderDetail.correction.defectEditDescription')}
      scrollable
    >
      <ImagePickerField
        label={t('orderDetail.correction.defectPhotos')}
        value={photos}
        onChange={setPhotos}
      />
      <TextField
        label={t('orderDetail.evidenceDialog.note')}
        placeholder={t('orderDetail.correction.defectNotePlaceholder')}
        value={note}
        onChangeText={setNote}
        multiline
      />
      <Button
        label={t('orderDetail.correction.submit')}
        size="lg"
        fullWidth
        haptic="success"
        loading={correct.isPending}
        onPress={() =>
          correct.mutate(
            {
              itemId: item.id,
              defectNote: note.trim(),
              defectPhotos: photos,
            },
            { onSuccess: onClose },
          )
        }
      />
    </Sheet>
  );
}

function RackSheet({
  orderId,
  item,
  visible,
  onClose,
}: {
  orderId: string;
  item: CorrectableItem;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const correct = useCorrectOrderItem(orderId);
  const [rackNumber, setRackNumber] = useState('');

  useEffect(() => {
    if (!visible) return;
    setRackNumber(item.rackNumber ?? '');
  }, [visible, item]);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('orderDetail.correction.editRack')}
      subtitle={t('orderDetail.correction.rackDescription')}
    >
      <RackPicker
        label={t('itemWorkflow.rackNumber')}
        value={rackNumber}
        onChange={setRackNumber}
      />
      <Button
        label={t('orderDetail.correction.submit')}
        size="lg"
        fullWidth
        haptic="success"
        loading={correct.isPending}
        onPress={() =>
          correct.mutate(
            {
              itemId: item.id,
              rackNumber: rackNumber.trim(),
            },
            { onSuccess: onClose },
          )
        }
      />
    </Sheet>
  );
}

function RewashSheet({
  item,
  visible,
  onClose,
}: {
  item: OrderItem;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const rewash = useRewashItem();

  const [category, setCategory] = useState('');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);

  const needsNote = category === 'other';

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('tasks.rewashReturn.title')}
      subtitle={t('tasks.rewashReturn.hint')}
      scrollable
    >
      <Select
        label={t('tasks.rewashReturn.categoryLabel')}
        value={category}
        onChange={setCategory}
        options={REWASH_CATEGORIES.map((v) => ({ value: v, label: labels.rewashCategories[v] ?? v }))}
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
      <Button
        label={t('tasks.rewashReturn.submit')}
        size="lg"
        fullWidth
        haptic="medium"
        loading={rewash.isPending}
        disabled={!category || (needsNote && !note.trim())}
        onPress={() =>
          rewash.mutate(
            {
              itemId: item.id,
              category,
              note: note.trim() || undefined,
              photos: photos.length > 0 ? photos : undefined,
            },
            { onSuccess: onClose },
          )
        }
      />
    </Sheet>
  );
}

function DeleteConfirm({
  orderId,
  item,
  visible,
  onClose,
}: {
  orderId: string;
  item: OrderItem;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const remove = useDeleteOrderItem(orderId);

  return (
    <ConfirmSheet
      visible={visible}
      onClose={onClose}
      loading={remove.isPending}
      destructive
      title={t('orderDetail.correction.deleteItem')}
      description={t('orderDetail.deleteItem.description', {
        shortId: item.shortId,
      })}
      confirmLabel={t('common.delete.confirm')}
      onConfirm={() => remove.mutate(item.id, { onSuccess: onClose })}
    />
  );
}
