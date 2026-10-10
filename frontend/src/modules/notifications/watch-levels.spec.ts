import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  WATCH_LEVEL_ORDER,
  WATCH_MODES,
  canTuneWatchNotifications,
  defaultWatchPreferences,
  isWatchLevelCustomized,
  nextWatchPreferences,
  watchMode,
  watchModeToPref,
} from './watch-levels';
import type { WatchLevelSetting } from './types/notification.types';
import { uzLatn } from '@/i18n/locales/uz-latn';
import { uzCyrl } from '@/i18n/locales/uz-cyrl';
import { ru } from '@/i18n/locales/ru';
import { en } from '@/i18n/locales/en';

/**
 * «Mening bildirishnomalarim» — kuzatuvchi xabarlari bo'yicha shaxsiy
 * sozlama. Rahbarga oddiy jarayon xabarlari yog'ilib, muhimlari ko'milardi.
 */
const root = resolve(__dirname, '../../../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

const level = (
  key: WatchLevelSetting['key'],
  inApp: boolean,
  phone: boolean,
  def = false,
): WatchLevelSetting => ({
  key,
  inApp,
  phone,
  defaultInApp: def,
  defaultPhone: def,
});

describe('watch levels', () => {
  it('uch holat ikki bayroqqa to‘g‘ri aylanadi (ma’nosiz «ilovada o‘chiq, telefonga yoniq» yo‘q)', () => {
    for (const mode of WATCH_MODES) {
      expect(watchMode(watchModeToPref(mode))).toBe(mode);
    }
    expect(watchMode({ inApp: false, phone: true })).toBe('off');
  });

  it('bitta daraja o‘zgarsa qolganlari saqlanadi', () => {
    const levels = [
      level('problem', true, true, true),
      level('workshop', false, false),
      level('routine', false, false),
    ];
    expect(nextWatchPreferences(levels, 'routine', 'app')).toEqual({
      problem: { inApp: true, phone: true },
      workshop: { inApp: false, phone: false },
      routine: { inApp: true, phone: false },
    });
  });

  it('«Odatiy holga qaytarish» faqat o‘zgartirilganda kerak', () => {
    const untouched = level('routine', false, false);
    const changed = level('routine', true, false);
    expect(isWatchLevelCustomized(untouched)).toBe(false);
    expect(isWatchLevelCustomized(changed)).toBe(true);
    expect(defaultWatchPreferences([changed])).toEqual({
      routine: { inApp: false, phone: false },
    });
  });

  it('sozlama faqat kuzatuvchi rollarga: bajaruvchining vazifasi o‘chirilmaydi', () => {
    expect(canTuneWatchNotifications('company_admin')).toBe(true);
    expect(canTuneWatchNotifications('manager')).toBe(true);
    expect(canTuneWatchNotifications('driver')).toBe(false);
    expect(canTuneWatchNotifications('washer')).toBe(false);
    expect(canTuneWatchNotifications(undefined)).toBe(false);
  });

  it('darajalar backend bilan bir xil', () => {
    const backend = read(
      'backend/src/modules/notifications/notification-levels.ts',
    );
    for (const key of WATCH_LEVEL_ORDER) {
      expect(backend).toContain(`'${key}'`);
    }
  });

  it('to‘rtala tilda har daraja va har holat matni bor', () => {
    for (const locale of [uzLatn, uzCyrl, ru, en]) {
      const block = locale.myNotifications as {
        levels: Record<string, { title: string; examples: string }>;
        modes: Record<string, string>;
      };
      for (const key of WATCH_LEVEL_ORDER) {
        expect(block.levels[key].title).toBeTruthy();
        expect(block.levels[key].examples).toBeTruthy();
      }
      for (const mode of WATCH_MODES) {
        expect(block.modes[mode]).toBeTruthy();
      }
    }
  });

  it('web va mobil ekran shu bitta mantiqni ishlatadi', () => {
    const web = read('frontend/src/components/notifications/MyNotificationsTab.tsx');
    const mobile = read('mobile/app/settings/my-notifications.tsx');
    for (const src of [web, mobile]) {
      expect(src).toContain('nextWatchPreferences');
      expect(src).toContain('watchMode(');
    }
  });
});
