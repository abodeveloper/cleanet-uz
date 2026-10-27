import { Clock, Route } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useOptimizeDriverStops } from '@/modules/orders';
import { Button, Callout } from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';

type LateStop = {
  orderId: string;
  orderNumber: number;
  scheduledAt: string;
  etaAt: string;
};

/**
 * Ro'yxat tepasida «Optimal tartib» — web `DriverTasksList` bilan bir xil:
 * server yo'l va kelishilgan vaqt bo'yicha tartib tuzadi, ulgurmaydiganlar
 * shu yerda aytiladi (haydovchi mijozga oldindan qo'ng'iroq qilsin).
 * Qo'lda tartib — kartadagi ↑/↓.
 */
export function DriverRouteOptimizeBar({
  phase,
}: {
  phase: 'pickup' | 'delivery';
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const optimize = useOptimizeDriverStops(phase);
  const [late, setLate] = useState<LateStop[]>([]);

  return (
    <View className="gap-2 pb-3">
      <Button
        label={t('tasks.driver.routeOptimize')}
        icon={Route}
        variant="outline"
        fullWidth
        loading={optimize.isPending}
        onPress={() =>
          optimize.mutate(undefined, {
            onSuccess: (res) => setLate(res?.late ?? []),
          })
        }
      />
      {late.length > 0 ? (
        <Callout
          tone="warning"
          icon={Clock}
          title={t('tasks.driver.routeLateTitle')}
          description={late
            .map((x) =>
              t('tasks.driver.routeLateLine', {
                number: x.orderNumber,
                agreed: formatDateTime(x.scheduledAt),
                eta: formatDateTime(x.etaAt),
              }),
            )
            .join('\n')}
        />
      ) : null}
    </View>
  );
}
