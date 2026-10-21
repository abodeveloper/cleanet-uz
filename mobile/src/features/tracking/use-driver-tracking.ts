import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Location from 'expo-location';
import { useEffect, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import { driverTrackingApi, type DriverTrackStatus } from '@/modules/driver-tracking';
import { translate } from '~/i18n';
import { queryClient } from '~/lib/query-client';
import { useAuthStore } from '~/stores/auth-store';
import {
  DRIVER_LOCATION_TASK,
  enqueuePoints,
  flushQueue,
  stopDriverTracking,
  toTrackPoint,
} from './driver-location-task';

/** Holatni shu oraliqda so'raymiz (ilova ochiq paytda). */
const STATUS_POLL_MS = 45_000;

/**
 * Expo Go'da fon vazifasi ishlamaydi (alohida ilova kerak). U yerda joy
 * faqat ilova OCHIQ turganda yuboriladi — ishlab chiqish va sinov uchun.
 */
const BACKGROUND_SUPPORTED =
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

/** Fondagi ruxsat haqidagi izoh kuniga bir martadan ko'p chiqmasin. */
let lastDisclosureAt = 0;

function askBackgroundDisclosure(): Promise<boolean> {
  if (Date.now() - lastDisclosureAt < 24 * 60 * 60 * 1000) return Promise.resolve(false);
  lastDisclosureAt = Date.now();
  return new Promise((resolve) =>
    Alert.alert(
      translate('mobile.tracking.disclosureTitle'),
      translate('mobile.tracking.disclosureBody'),
      [
        { text: translate('mobile.tracking.later'), style: 'cancel', onPress: () => resolve(false) },
        { text: translate('mobile.tracking.allow'), onPress: () => resolve(true) },
      ],
    ),
  );
}

/**
 * Haydovchi uchun: server «yo'ldasiz» desa joy yuborishni yoqadi, aks holda
 * o'chiradi. Qaror har doim serverda (`driver-tracking-rules.ts`).
 */
export function useDriverTracking() {
  const token = useAuthStore((s) => s.token);
  const role = useAuthStore((s) => s.user?.role);
  const enabled = Boolean(token) && role === 'driver';
  const watchRef = useRef<Location.LocationSubscription | null>(null);

  useEffect(() => {
    if (!enabled) {
      void stopDriverTracking();
      watchRef.current?.remove();
      watchRef.current = null;
      return;
    }

    let cancelled = false;
    let checking = false;

    const stopForegroundWatch = () => {
      watchRef.current?.remove();
      watchRef.current = null;
    };

    const startForegroundWatch = async (status: DriverTrackStatus) => {
      if (watchRef.current) return;
      watchRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: status.intervalSec * 1000,
          distanceInterval: status.distanceM,
        },
        (loc) => {
          void enqueuePoints([toTrackPoint(loc)]).then(() => flushQueue());
        },
      );
    };

    const startBackground = async (status: DriverTrackStatus) => {
      if (await Location.hasStartedLocationUpdatesAsync(DRIVER_LOCATION_TASK)) return true;
      let bg = await Location.getBackgroundPermissionsAsync();
      if (bg.status !== 'granted' && bg.canAskAgain !== false) {
        if (!(await askBackgroundDisclosure())) return false;
        bg = await Location.requestBackgroundPermissionsAsync();
      }
      if (bg.status !== 'granted') return false;
      await Location.startLocationUpdatesAsync(DRIVER_LOCATION_TASK, {
        accuracy: Location.Accuracy.High,
        timeInterval: status.intervalSec * 1000,
        distanceInterval: status.distanceM,
        deferredUpdatesInterval: status.intervalSec * 1000,
        pausesUpdatesAutomatically: false,
        activityType: Location.ActivityType.AutomotiveNavigation,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: translate('mobile.tracking.notificationTitle'),
          notificationBody: translate('mobile.tracking.notificationBody'),
          notificationColor: '#14d34b',
        },
      });
      return true;
    };

    const check = async () => {
      if (checking || cancelled) return;
      checking = true;
      try {
        const status = await driverTrackingApi.status();
        if (cancelled) return;
        if (!status.track) {
          await stopDriverTracking();
          stopForegroundWatch();
          void flushQueue();
          return;
        }
        const fg = await Location.requestForegroundPermissionsAsync();
        if (fg.status !== 'granted') return;
        const background = BACKGROUND_SUPPORTED && (await startBackground(status));
        // Fon ruxsati yo'q bo'lsa ham ilova ochiq paytda yuboramiz.
        if (background) stopForegroundWatch();
        else await startForegroundWatch(status);
        void flushQueue();
      } catch {
        // Internet yo'q — keyingi tekshiruvda.
      } finally {
        checking = false;
      }
    };

    void check();
    const interval = setInterval(() => void check(), STATUS_POLL_MS);
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    // Haydovchi «Yo'lga chiqdim» / «Topshirdim» bosgach — kutmasdan tekshiramiz.
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = queryClient.getMutationCache().subscribe((event) => {
      if (event.type !== 'updated' || event.mutation.state.status !== 'success') return;
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => void check(), 1500);
    });

    return () => {
      cancelled = true;
      clearInterval(interval);
      appState.remove();
      unsubscribe();
      if (debounce) clearTimeout(debounce);
      stopForegroundWatch();
    };
  }, [enabled]);
}
