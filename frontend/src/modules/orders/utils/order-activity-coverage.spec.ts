import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { describeOrderActivity } from './order-activity';
import type { OrderActivityLog } from '@/modules/orders';
import { uzLatn } from '../../../i18n/locales/uz-latn';
import { uzCyrl } from '../../../i18n/locales/uz-cyrl';
import { ru } from '../../../i18n/locales/ru';
import { en } from '../../../i18n/locales/en';

/**
 * Drift-guard: buyurtma tarixida XOM KALIT ko'rinmasin.
 *
 * `describeOrderActivity` da tarjimasi bo'lmagan hodisa ekranga
 * «order_item_lost» bo'lib chiqib ketardi. Backendda yangi
 * `OrderActivityType` paydo bo'lsa shu test darhol qizil bo'ladi va aynan
 * qaysi tur/qaysi til yetishmayotganini aytadi.
 */

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../../../..');

function readEnumValues(): string[] {
  const source = readFileSync(
    resolve(repoRoot, 'backend/src/common/enums/index.ts'),
    'utf8',
  );
  const block = source.match(/export enum OrderActivityType \{([\s\S]*?)\n\}/);
  if (!block) throw new Error('OrderActivityType enum topilmadi');
  return [...block[1].matchAll(/=\s*'([a-z_]+)'/g)].map((m) => m[1]);
}

function readHandledCases(): Set<string> {
  const source = readFileSync(resolve(here, 'order-activity.ts'), 'utf8');
  return new Set(
    [...source.matchAll(/case '([a-z_]+)':/g)].map((m) => m[1]),
  );
}

const LOCALES = {
  'uz-Latn': uzLatn,
  'uz-Cyrl': uzCyrl as unknown as typeof uzLatn,
  ru: ru as unknown as typeof uzLatn,
  en: en as unknown as typeof uzLatn,
};

describe('buyurtma tarixi — hodisa qamrovi', () => {
  const types = readEnumValues();

  it('enum bo‘sh emas', () => {
    expect(types.length).toBeGreaterThan(50);
  });

  it('har bir hodisa turining jurnal nomi to‘rtala tilda bor', () => {
    const missing: string[] = [];
    for (const [locale, bundle] of Object.entries(LOCALES)) {
      const labels = bundle.auditHub.orders.activity as Record<string, string>;
      for (const type of types) {
        if (!labels[type]) missing.push(`${locale}: ${type}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('tarixdagi tafsilotli matn kalitlari to‘rtala tilda bor', () => {
    const used = [
      ...readFileSync(resolve(here, 'order-activity.ts'), 'utf8').matchAll(
        /'orderDetail\.activity\.([A-Za-z0-9.]+)'/g,
      ),
    ].map((m) => m[1]);
    const missing: string[] = [];
    for (const [locale, bundle] of Object.entries(LOCALES)) {
      const activity = bundle.orderDetail.activity as Record<string, unknown>;
      for (const key of used) {
        const value = key
          .split('.')
          .reduce<unknown>(
            (acc, part) =>
              acc && typeof acc === 'object'
                ? (acc as Record<string, unknown>)[part]
                : undefined,
            activity,
          );
        if (typeof value !== 'string') missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('hech bir hodisa ekranda xom kalit yoki to‘ldirilmagan shablon bermaydi', () => {
    // Har bir tur uchun «eng kambag'al» metadata: hodisa endigina qo'shilgan
    // va eski yozuvlarda maydonlar yo'q bo'lgan holat.
    const t = (key: string, params?: Record<string, string | number>) => {
      const value = key
        .split('.')
        .reduce<unknown>(
          (acc, part) =>
            acc && typeof acc === 'object'
              ? (acc as Record<string, unknown>)[part]
              : undefined,
          uzLatn as unknown as Record<string, unknown>,
        );
      const template = typeof value === 'string' ? value : key;
      return params
        ? template.replace(/\{\{(\w+)\}\}/g, (_, k: string) =>
            String(params[k] ?? ''),
          )
        : template;
    };
    const statuses = uzLatn.orderStatus as unknown as Record<string, string>;

    const bad: string[] = [];
    for (const type of types) {
      const log = {
        id: type,
        activityType: type,
        shortId: 'ab12',
        fromStatus: 'washing',
        toStatus: 'packaging',
        createdAt: '2026-01-01T00:00:00.000Z',
        performedBy: null,
        performedByRole: null,
        metadata: {},
      } as unknown as OrderActivityLog;
      const text = describeOrderActivity(log, t, statuses);
      if (!text.trim()) bad.push(`${type}: bo'sh`);
      if (text.includes('{{')) bad.push(`${type}: to'ldirilmagan — ${text}`);
      if (text === type) bad.push(`${type}: xom kalit`);
    }
    expect(bad).toEqual([]);
  });

  it('buyum oqimdan chiqishi alohida tushuntiriladi', () => {
    // Bu to'rttasi eng ko'p savol tug'diradi — umumiy zaxira nom yetmaydi.
    const handled = readHandledCases();
    for (const type of [
      'order_item_lost',
      'order_item_found',
      'order_item_not_arrived',
      'order_item_cancelled',
    ]) {
      expect(handled.has(type)).toBe(true);
    }
  });
});
