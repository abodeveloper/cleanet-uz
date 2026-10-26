import { ANOMALY_METRICS } from '../analytics/anomaly-rules';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { NOTIFICATION_MESSAGE_KEYS } from '../../notifications/notification-messages';
import { watchLevelForType } from '../../notifications/notification-levels';
import { topicForType } from '../../notifications/notification-topics';
import { notificationEmoji } from '../../notifications/notification-emoji';
import {
  DAILY_FINDINGS_MAX,
  buildDailyHealthNotification,
} from './business-health-notifier.service';
import type { HealthFinding } from './business-health-rules';

const finding = (
  id: string,
  severity: HealthFinding['severity'],
): HealthFinding => ({
  id,
  area: 'workshop',
  severity,
  title: `${id} sarlavhasi`,
  facts: [],
  action: '',
});

/**
 * Ertalabki biznes tahlili xabari. Notifier `notifications/` papkasidan
 * tashqarida turgani uchun u yerdagi guardlar uni ko'rmaydi — ulanish shu
 * yerda tekshiriladi (mavzu, matn kaliti, daraja, emoji).
 */
describe('ertalabki biznes tahlili xabari', () => {
  it('muammo yo‘q yoki faqat ma’lumot bo‘lsa yuborilmaydi', () => {
    expect(buildDailyHealthNotification([])).toBeNull();
    expect(buildDailyHealthNotification([finding('debt', 'info')])).toBeNull();
  });

  it('sonlar va ro‘yxat; 0 bo‘lgan son parametr bo‘lib ketmaydi', () => {
    const n = buildDailyHealthNotification([
      finding('losses', 'critical'),
      finding('debt', 'info'),
    ])!;
    expect(n.data).toMatchObject({
      msg: 'business_health_daily',
      ask: 'health',
      url: '/',
      count: 1,
      critical: 1,
      findings: ['losses'],
    });
    expect(n.data).not.toHaveProperty('warning');
    expect(n.title).toBe('Biznes tahlili: 1 ta jiddiy muammo');
    expect(n.watch).toBe(true);
  });

  it('ro‘yxat cheklangan, qolgani AI yordamchida', () => {
    const many = Array.from({ length: 8 }, (_, i) =>
      finding(`f${i}`, 'warning'),
    );
    const n = buildDailyHealthNotification(many)!;
    expect((n.data!.findings as string[]).length).toBe(DAILY_FINDINGS_MAX);
    expect(n.data!.count).toBe(8);
  });

  it('bildirishnoma tizimiga to‘liq ulangan', () => {
    expect(topicForType('business_health_daily')).toBe('business_health');
    expect(NOTIFICATION_MESSAGE_KEYS).toContain('business_health_daily');
    expect(watchLevelForType('business_health_daily')).toBe('problem');
    expect(notificationEmoji({ type: 'business_health_daily' })).toBe('📊');
  });

  it('har topilma kodi to‘rtala tilda nomlangan', () => {
    const rules = readFileSync(
      resolve(__dirname, 'business-health-rules.ts'),
      'utf8',
    );
    const service = readFileSync(
      resolve(__dirname, 'business-health.service.ts'),
      'utf8',
    );
    const ids = new Set([
      ...[...rules.matchAll(/id: '([a-z_]+)'/g)].map((m) => m[1]),
      ...[...service.matchAll(/id: '([a-z_]+)'/g)].map((m) => m[1]),
    ]);
    // `pending_expenses` / `_waivers` / `_transfers` bitta `pending_money` bo'lib ketadi.
    for (const id of [
      'pending_expenses',
      'pending_waivers',
      'pending_transfers',
    ])
      ids.delete(id);
    ids.delete('pending_money');
    ids.add('pending_money');
    // G'ayrioddiy kun topilmalari kodi shablondan (`anomaly_<metric>`).
    for (const metric of Object.keys(ANOMALY_METRICS))
      ids.add(`anomaly_${metric}`);
    for (const locale of ['uz-latn', 'uz-cyrl', 'ru', 'en']) {
      const src = readFileSync(
        resolve(
          __dirname,
          `../../../../../frontend/src/i18n/locales/${locale}.ts`,
        ),
        'utf8',
      );
      const block = /healthFinding: \{([\s\S]*?)\n {6}\}/.exec(src)?.[1] ?? '';
      const missing = [...ids].filter(
        (id) => !new RegExp(`\\b${id}: '`).test(block),
      );
      expect({ locale, missing }).toEqual({ locale, missing: [] });
    }
  });
});
