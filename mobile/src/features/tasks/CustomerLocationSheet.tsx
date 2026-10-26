import { MapPin } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  customersApi,
  useUpdateCustomerLocation,
} from '@/modules/customers';
import { useUpdateOrderServiceLocation } from '@/modules/orders';
import { queryKeys } from '@/api';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Sheet, Text, TextField, appToast } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { sanitizeCoordinate, toNumberValue } from '~/lib/format';
import { useCurrentPosition } from '~/lib/use-current-position';

/**
 * Mijoz lokatsiyasini tuzatish — haydovchi/joyida yuvuvchi eshik oldida
 * turib manzilni aniqlaydi. GPS (`expo-location`) yoki qo'lda kiritish.
 * Buyurtma o‘z manziliga ega bo‘lsa — kartaga emas, buyurtmaga yoziladi.
 */
export function CustomerLocationSheet({
  visible,
  onClose,
  customerId,
  orderId,
  serviceAddressOverride = false,
  address,
  lat,
  lng,
}: {
  visible: boolean;
  onClose: () => void;
  customerId: string;
  orderId?: string;
  serviceAddressOverride?: boolean;
  address: string | null | undefined;
  lat?: string | number | null;
  lng?: string | number | null;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const updateCustomer = useUpdateCustomerLocation(customerId);
  const updateOrder = useUpdateOrderServiceLocation(orderId ?? '');
  // Vazifa ekranidan — pin shu buyurtmaga; override yo‘q bo‘lsa kartaga ham.
  const useOrderTarget = Boolean(orderId);
  const [customerSyncPending, setCustomerSyncPending] = useState(false);
  const updatePending =
    updateOrder.isPending ||
    updateCustomer.isPending ||
    customerSyncPending;

  const { locating, locate } = useCurrentPosition();
  const [addressDraft, setAddressDraft] = useState('');
  const [latDraft, setLatDraft] = useState('');
  const [lngDraft, setLngDraft] = useState('');

  useEffect(() => {
    if (!visible) return;
    setAddressDraft(address ?? '');
    setLatDraft(lat != null ? String(lat) : '');
    setLngDraft(lng != null ? String(lng) : '');
  }, [visible, address, lat, lng]);

  const useCurrentLocation = async () => {
    const position = await locate();
    if (!position) return;
    setLatDraft(String(position.lat));
    setLngDraft(String(position.lng));
    if (position.address) setAddressDraft(position.address);
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={
        useOrderTarget
          ? t('tasks.driver.updateOrderLocationTitle')
          : t('tasks.driver.updateLocationTitle')
      }
      subtitle={
        useOrderTarget
          ? t('tasks.driver.updateOrderLocationDesc')
          : t('tasks.driver.updateLocationDesc')
      }
      scrollable
    >
      <Button
        label={t('customers.location.currentLocation')}
        icon={MapPin}
        variant="outline"
        fullWidth
        loading={locating}
        disabled={locating}
        onPress={() => void useCurrentLocation()}
      />

      <TextField
        label={t('common.fields.address')}
        placeholder={t('common.fields.address')}
        value={addressDraft}
        onChangeText={setAddressDraft}
        multiline
      />

      <View className="flex-row gap-3">
        {/* Pul maydoni emas: koordinata kasri 2 xonaga qisqarmasligi kerak. */}
        <TextField
          containerClassName="flex-1"
          label="Lat"
          value={latDraft}
          onChangeText={(value) => setLatDraft(sanitizeCoordinate(value))}
          keyboardType="decimal-pad"
        />
        <TextField
          containerClassName="flex-1"
          label="Lng"
          value={lngDraft}
          onChangeText={(value) => setLngDraft(sanitizeCoordinate(value))}
          keyboardType="decimal-pad"
        />
      </View>

      <Text variant="caption" tone="muted">
        {t('customers.location.hint')}
      </Text>

      <Button
        label={t('common.actions.save')}
        size="lg"
        fullWidth
        haptic="success"
        loading={updatePending}
        onPress={() => {
          const locationLat = toNumberValue(latDraft) ?? undefined;
          const locationLng = toNumberValue(lngDraft) ?? undefined;
          if (locationLat == null || locationLng == null) {
            appToast.error(t('customers.location.pinRequiredToSave'));
            return;
          }
          const payload = {
            address: addressDraft.trim() || undefined,
            locationLat,
            locationLng,
          };
          if (useOrderTarget) {
            updateOrder.mutate(payload, {
              onSuccess: () => {
                if (!serviceAddressOverride) {
                  setCustomerSyncPending(true);
                  void customersApi
                    .updateLocation(customerId, payload)
                    .catch(() => undefined)
                    .finally(() => {
                      void queryClient.invalidateQueries({
                        queryKey: queryKeys.customers.all,
                      });
                      void queryClient.invalidateQueries({
                        queryKey: queryKeys.customers.detail(customerId),
                      });
                      setCustomerSyncPending(false);
                      onClose();
                    });
                  return;
                }
                onClose();
              },
            });
            return;
          }
          updateCustomer.mutate(payload, { onSuccess: onClose });
        }}
      />
    </Sheet>
  );
}
