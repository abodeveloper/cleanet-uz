import type { CompanyOverview } from '@/modules/companies';
import type { TranslationParams } from '@/i18n';
import { formatAuditValue, parseAuditSnapshot } from '@/pages/finance/audit-snapshot';

export type OverviewAuditRow = CompanyOverview['recentSettingsChanges'][number];

export function fieldLabel(
  key: string,
  t: (key: string, params?: TranslationParams) => string,
) {
  const translated = t(`auditHub.domain.fields.${key}`);
  return translated === `auditHub.domain.fields.${key}` ? key : translated;
}

/**
 * Amal kodi → sozlamalar sahifasidagi nomi. Katalog kengaysa shu yerga
 * qo'shiladi (kod ko'rinib qolmasin).
 */
const ACTION_LABEL_KEYS: Record<string, string> = {
  intake_confirm: 'settings.company.intakeRoles.title',
  warehouse_dispatch: 'settings.company.warehouseDispatchRoles.title',
  // Eski kodlar — jurnaldagi tarixiy yozuvlar o'qilishi kerak.
  warehouse_place: 'settings.company.warehouseRoles.title',
  dispatch_confirm: 'settings.company.dispatchRoles.title',
  order_mark_urgent: 'settings.company.urgentRoles.title',
  expense_approve: 'settings.company.expenseApproveRoles.title',
  loss_resolve: 'settings.company.lossResolveRoles.title',
  item_label_reissue: 'settings.company.itemLabelReissueRoles.title',
  order_item_remove: 'settings.company.itemRemoveRoles.title',
  rules_edit: 'settings.company.rulesEditRoles.title',
  vehicle_manage: 'settings.company.vehicleManageRoles.title',
  vehicle_engine_control: 'settings.company.vehicleEngineRoles.title',
  promotions_manage: 'settings.company.promotionsRoles.title',
  customer_gift: 'settings.company.customerGiftRoles.title',
  promo_sms_send: 'settings.company.managerPermissions.groups.promo_sms.title',
};

/**
 * Sozlama obyektlari (JSONB) — o'qiladigan ko'rinishda.
 *
 * `actionPermissions` va `fieldRules` — obyekt. Ilgari ular xom JSON bo'lib
 * chiqardi (`{"packaging_rack":"required"}`): super admin nima o'zgarganini
 * ajrata olmasdi. Endi tarjima qilingan nomlar bilan ko'rsatiladi.
 */
function formatSettingsObject(
  key: string,
  value: Record<string, unknown>,
  t: (key: string, params?: TranslationParams) => string,
  roles: Record<string, string>,
): string {
  const entries = Object.entries(value);
  if (entries.length === 0) return t('companies.overview.auditDefaultValue');

  // Korxona nuqtasi — «lat: … · lng: …» o'rniga bitta koordinata satri.
  if (key === 'workshopLocation' && typeof value.lat === 'number' && typeof value.lng === 'number') {
    return `${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}`;
  }

  if (key === 'actionPermissions') {
    return entries
      .map(([action, raw]) => {
        const label = translateOrKey(ACTION_LABEL_KEYS[action] ?? '', t, action);
        if (Array.isArray(raw)) {
          const names = raw.map((role) => roles[String(role)] ?? String(role));
          return `${label}: ${
            names.length ? names.join(', ') : t('companies.overview.auditAdminOnly')
          }`;
        }
        if (raw && typeof raw === 'object' && Array.isArray((raw as { grants?: unknown[] }).grants)) {
          const grants = (raw as { grants: Array<{ role: string; userIds?: string[] }> }).grants;
          const parts = grants.map((g) => {
            const roleName = roles[g.role] ?? g.role;
            if (g.userIds?.length) {
              return `${roleName} (${g.userIds.length} tanlangan)`;
            }
            return roleName;
          });
          return `${label}: ${
            parts.length ? parts.join(', ') : t('companies.overview.auditAdminOnly')
          }`;
        }
        return label;
      })
      .join(' · ');
  }

  if (key === 'fieldRules') {
    return entries
      .map(([field, mode]) => {
        const label = translateOrKey(
          `settings.company.fieldRules.fields.${field}.label`,
          t,
          field,
        );
        const modeLabel = translateOrKey(
          `settings.company.fieldRules.modes.${String(mode)}`,
          t,
          String(mode),
        );
        return `${label}: ${modeLabel}`;
      })
      .join(' · ');
  }

  return entries.map(([k, v]) => `${k}: ${String(v)}`).join(' · ');
}

function translateOrKey(
  key: string,
  t: (key: string, params?: TranslationParams) => string,
  fallback: string,
): string {
  const translated = t(key);
  return translated === key ? fallback : translated;
}

/** Provayder — brend nomi, tarjima qilinmaydi. */
const AI_PROVIDER_NAMES: Record<string, string> = {
  gemini: 'Gemini',
  anthropic: 'Claude',
  deepinfra: 'DeepInfra',
};

const PRINT_LOCALE_KEYS: Record<string, { name: string; script?: string }> = {
  'uz-Latn': { name: 'uzLatn', script: 'latin' },
  'uz-New': { name: 'uzNew', script: 'newLatin' },
  'uz-Cyrl': { name: 'uzCyrl', script: 'cyrillic' },
  ru: { name: 'ru' },
  en: { name: 'en' },
};

export function formatOverviewAuditValue(
  key: string,
  value: unknown,
  formatDateTime: (value: string) => string,
  t: (key: string, params?: TranslationParams) => string,
  roles: Record<string, string>,
) {
  // AI kaliti: ichki kod emas, sozlamadagi nom.
  if (key === 'aiKeySource' && (value === 'own' || value === 'platform')) {
    return t(
      value === 'own'
        ? 'settings.companyAi.sourceOwn'
        : 'settings.companyAi.sourcePlatform',
    );
  }
  // Chek tili: «uz-New» emas, sozlamadagi nom («O'zbekcha · yangi lotin»).
  if (key === 'printLocale' && typeof value === 'string' && PRINT_LOCALE_KEYS[value]) {
    const keys = PRINT_LOCALE_KEYS[value];
    const name = t(`locale.names.${keys.name}`);
    return keys.script ? `${name} · ${t(`locale.scripts.${keys.script}`)}` : name;
  }
  if (key === 'aiLlmProvider' && typeof value === 'string') {
    return AI_PROVIDER_NAMES[value] ?? value;
  }
  if (value != null && typeof value === 'object') {
    if (Array.isArray(value)) {
      return value.map((item) => roles[String(item)] ?? String(item)).join(', ');
    }
    return formatSettingsObject(
      key,
      value as Record<string, unknown>,
      t,
      roles,
    );
  }
  return formatAuditValue(key, value, { formatDateTime });
}

/**
 * Jurnaldagi `note` — ichki kod (`admin_created`, `telegram_resync`).
 * Ekranda kod emas, o'zbekcha izoh ko'rinishi kerak; tarjimasi yo'q kod
 * o'z holicha qoladi (eski yozuvlar yo'qolmasin).
 */
export function auditNoteLabel(
  note: string | null | undefined,
  t: (key: string, params?: TranslationParams) => string,
): string | null {
  const code = note?.trim();
  if (!code) return null;
  const key = `platformAudit.notes.${code}`;
  const translated = t(key);
  return translated === key ? code : translated;
}

export function auditPreviewLine(
  row: OverviewAuditRow,
  t: (key: string, params?: TranslationParams) => string,
  formatDateTime: (value: string) => string,
  roles: Record<string, string> = {},
): string | null {
  const view = parseAuditSnapshot(row.snapshot);
  if (view.isDiff && view.changes.length > 0) {
    const first = view.changes[0];
    const from = formatOverviewAuditValue(
      first.key,
      first.from,
      formatDateTime,
      t,
      roles,
    );
    const to = formatOverviewAuditValue(
      first.key,
      first.to,
      formatDateTime,
      t,
      roles,
    );
    const label = fieldLabel(first.key, t);
    const extra =
      view.changes.length > 1
        ? ` (+${view.changes.length - 1})`
        : '';
    return `${label}: ${from} → ${to}${extra}`;
  }
  return auditNoteLabel(row.note, t);
}
