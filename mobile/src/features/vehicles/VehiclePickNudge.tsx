import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { onWorkStarted, whenWorkNudgeIdle } from '@/modules/attendance/work-start-nudge';
import { driverTrackingApi, type MyVehicleState } from '@/modules/driver-tracking';
import { useTranslation } from '~/i18n';
import { useCurrentRole } from '~/stores/auth-store';
import { VehiclePickSheet } from './VehiclePickSheet';

/** «Keyinroq» bosilsa shuncha vaqt qayta so'ralmaydi (web bilan bir xil). */
const SNOOZE_MS = 60 * 60_000;

/**
 * Web `VehiclePickNudge` ning aksi: haydovchi kunning birinchi ishini
 * boshlaganda (umumiy api qatlamidagi `announceWorkStarted` signali) bir
 * marta so'raladi; savol berilsinmi — serverda (`ask`). Ishni to'smaydi.
 */
export function VehiclePickNudge() {
  const { t } = useTranslation();
  const role = useCurrentRole();
  const qc = useQueryClient();
  const [state, setState] = useState<MyVehicleState | null>(null);
  const [visible, setVisible] = useState(false);
  const snoozedAt = useRef<number | null>(null);

  useEffect(() => {
    if (role !== 'driver') return;
    return onWorkStarted(() => {
      if (snoozedAt.current && Date.now() - snoozedAt.current < SNOOZE_MS) return;
      void driverTrackingApi
        .myVehicle()
        .then((fresh) => {
          qc.setQueryData(['driver-tracking', 'mine'], fresh);
          if (!fresh.ask) return;
          whenWorkNudgeIdle(() => {
            setState(fresh);
            setVisible(true);
          });
        })
        .catch(() => undefined);
    });
  }, [role, qc]);

  if (!state) return null;
  return (
    <VehiclePickSheet
      visible={visible}
      onClose={() => {
        snoozedAt.current = Date.now();
        setVisible(false);
      }}
      state={state}
      dismissLabel={t('vehicles.mine.later')}
    />
  );
}
