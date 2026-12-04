import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { DetailFacts, DetailSection } from '@/components/common';
import { Button } from '@/components/ui/button';
import type { CompanyOverview } from '@/modules/companies';
import { useFormatDate, useTranslation } from '@/i18n';
import type { TranslationParams } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { CompanyAuditChangeDialog } from './CompanyAuditChangeDialog';
import { auditPreviewLine, type OverviewAuditRow } from './audit-format';
import { ReadOnlyBanner } from './shared';

const LOCATION_FIELDS = [
  'intake_location',
  'drying_location',
  'packaging_rack',
  'warehouse_location',
] as const;

/** Jurnal birdaniga hammasi ochilsa sahifa 2 000 pikselga cho'zilardi. */
const AUDIT_PREVIEW = 5;

function formatRetentionDays(
  days: number,
  t: (key: string, params?: TranslationParams) => string,
  kind: 'audit' | 'orderHistory' | 'recording',
) {
  if (kind === 'orderHistory' && days === 0) {
    return t('companies.overview.orderHistoryUnlimited');
  }
  return t('companies.overview.retentionDays', { days });
}

/**
 * Korxona rahbari o'zi qo'ygan sozlamalar (faqat ko'rish) va ularning
 * o'zgarish jurnali. Ogohlantirishlar, jamoa va ulangan xizmatlar bu yerda
 * emas: ular «Diqqat», «Umumiy» va «Imkoniyatlar»da; imtiyozli muhlat —
 * «Obuna va to'lovlar»da (2026-12-05, har fakt bitta joyda). Bo'limlar
 * oddiy «nom — qiymat» qatorlari: ilgari har qiymat rangli ikonkali alohida
 * plitka edi va o'qish qiyin edi.
 */
export function CompanyOverviewTab({ overview }: { overview: CompanyOverview }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles } = useLabels();
  const [auditRow, setAuditRow] = useState<OverviewAuditRow | null>(null);
  const [allAudit, setAllAudit] = useState(false);

  const { settings, recentSettingsChanges } = overview;
  // Server hisoblab beradi (rahbar har doim ichida). Bo'sh ro'yxat —
  // «faqat rahbar» degani, shuning uchun bu yerda default rol taxmin
  // qilinmaydi.
  const intakeRoles =
    settings.workRules.actionPermissions.intake_confirm?.filter(
      (role) => role !== 'company_admin',
    ) ?? [];
  const notifications = settings.notifications;
  const onOff = (on: boolean) =>
    on ? t('companies.overview.enabled') : t('companies.overview.disabled');

  const auditRows = allAudit
    ? recentSettingsChanges
    : recentSettingsChanges.slice(0, AUDIT_PREVIEW);

  return (
    <div className="space-y-6">
      <ReadOnlyBanner>{t('companies.overview.readOnlyHint')}</ReadOnlyBanner>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <DetailSection title={t('companies.overview.workRulesTitle')}>
          <DetailFacts
            rows={[
              {
                label: t('companies.overview.intakeRolesLabel'),
                value: [roles.company_admin, ...intakeRoles.map((r) => roles[r] ?? r)].join(', '),
              },
              ...LOCATION_FIELDS.map((code) => ({
                label: t(`settings.company.fieldRules.fields.${code}.label`),
                value: t(
                  `settings.company.fieldRules.modes.${settings.workRules.fieldRules[code] ?? 'required'}`,
                ),
              })),
            ]}
          />
        </DetailSection>

        <DetailSection title={t('companies.overview.financeTitle')}>
          <DetailFacts
            rows={[
              {
                label: t('settings.company.waiver.maxLabel'),
                value: formatMoney(settings.finance.waiverMaxAmount),
              },
              {
                label: t('settings.company.waiver.thresholdLabel'),
                value: formatMoney(settings.finance.waiverCommentThreshold),
              },
              {
                label: t('settings.company.qualityCall.title'),
                value: onOff(settings.quality.qualityCallEnabled),
              },
            ]}
          />
        </DetailSection>

        <DetailSection title={t('companies.overview.retentionTitle')}>
          <DetailFacts
            rows={[
              {
                label: t('settings.company.auditRetention.label'),
                value: formatRetentionDays(settings.retention.auditDays, t, 'audit'),
              },
              {
                label: t('settings.company.orderHistoryRetention.label'),
                value: formatRetentionDays(settings.retention.orderHistoryDays, t, 'orderHistory'),
              },
              {
                label: t('companies.overview.recordingRetention'),
                value: formatRetentionDays(settings.retention.recordingDays, t, 'recording'),
              },
            ]}
          />
        </DetailSection>

        <DetailSection title={t('companies.overview.notificationsTitle')}>
          <DetailFacts
            rows={[
              {
                label: t('companies.overview.notificationsCustomized'),
                value:
                  notifications.customizedTopicCount === 0
                    ? t('companies.overview.notificationsDefault')
                    : t('companies.overview.notificationsCustomizedCount', {
                        count: notifications.customizedTopicCount,
                        total: notifications.totalTopics,
                      }),
              },
              {
                label: t('companies.overview.notificationsDisabled'),
                value:
                  notifications.disabledChannelCount === 0
                    ? t('companies.overview.notificationsAllOn')
                    : t('companies.overview.notificationsDisabledCount', {
                        count: notifications.disabledChannelCount,
                      }),
              },
            ]}
          />
        </DetailSection>
      </div>

      <DetailSection
        title={t('companies.overview.auditTitle')}
        description={t('companies.overview.auditDescription')}
      >
        {recentSettingsChanges.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('companies.overview.auditEmpty')}</p>
        ) : (
          <div className="-mx-4 -mb-4 sm:-mx-5 sm:-mb-5">
            <ul className="divide-y divide-border/60 border-t border-border/60">
              {auditRows.map((row) => {
                const preview = auditPreviewLine(row, t, formatDateTime, roles);
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => setAuditRow(row)}
                      className={cn(
                        'flex w-full items-center gap-3 px-4 py-3 text-left transition-colors sm:px-5',
                        'hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {row.actorName?.trim() || t('companies.overview.auditUnknownActor')}
                          <span className="font-normal text-muted-foreground">
                            {' · '}
                            {t(`auditHub.domain.entity.${row.entityType}`)}
                            {', '}
                            {t(`auditHub.domain.action.${row.action}`).toLowerCase()}
                          </span>
                        </p>
                        <p className="truncate text-[13px] text-muted-foreground">
                          {preview || t('companies.overview.auditOpenHint')}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {formatDateTime(row.createdAt)}
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
            {recentSettingsChanges.length > AUDIT_PREVIEW && (
              <div className="border-t border-border/60 px-4 py-2.5 sm:px-5">
                <Button variant="ghost" size="sm" onClick={() => setAllAudit((v) => !v)}>
                  {allAudit
                    ? t('companies.detail.auditLess')
                    : t('companies.detail.auditMore', {
                        count: recentSettingsChanges.length - AUDIT_PREVIEW,
                      })}
                </Button>
              </div>
            )}
          </div>
        )}
      </DetailSection>

      <CompanyAuditChangeDialog
        row={auditRow}
        open={auditRow !== null}
        onOpenChange={(open) => {
          if (!open) setAuditRow(null);
        }}
      />
    </div>
  );
}
