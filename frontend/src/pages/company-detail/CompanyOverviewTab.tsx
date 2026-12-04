import { useState } from 'react';
import {
  Archive,
  Bell,
  ChevronRight,
  HandCoins,
  History,
  PhoneCall,
  Receipt,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Timer,
  Wallet,
} from 'lucide-react';
import type { CompanyOverview } from '@/modules/companies';
import { useFormatDate, useTranslation } from '@/i18n';
import type { TranslationParams } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { CompanyAuditChangeDialog } from './CompanyAuditChangeDialog';
import { auditPreviewLine, type OverviewAuditRow } from './audit-format';
import {
  FieldModeTile,
  OverviewSection,
  ReadOnlyBanner,
  RoleChip,
  SettingTile,
} from './shared';

const LOCATION_FIELDS = [
  'intake_location',
  'drying_location',
  'packaging_rack',
  'warehouse_location',
] as const;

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
 * Korxona rahbari o'zi qo'ygan sozlamalar (faqat ko'rish). Ogohlantirishlar,
 * jamoa va ulangan xizmatlar bu yerda emas: ular «Diqqat», «Umumiy» va
 * «Imkoniyatlar»da (2026-12-05).
 */
export function CompanyOverviewTab({
  overview,
}: {
  overview: CompanyOverview;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles } = useLabels();
  const [auditRow, setAuditRow] = useState<OverviewAuditRow | null>(null);

  const {
    settings,
    recentSettingsChanges,
  } = overview;
  // Server hisoblab beradi (rahbar har doim ichida). Bo'sh ro'yxat —
  // «faqat rahbar» degani, shuning uchun bu yerda default rol taxmin
  // qilinmaydi: aks holda korxona faqat rahbarni qoldirgan bo'lsa ham
  // kartochkada qadoqlovchi ko'rinib turardi.
  const intakeRoles =
    settings.workRules.actionPermissions.intake_confirm?.filter(
      (role) => role !== 'company_admin',
    ) ?? [];

  const graceDays =
    overview.companyGraceDays ?? overview.platformDefaults.graceDays;


  const notifications = settings.notifications;

  return (
    <div className="space-y-6">
      {(
        <ReadOnlyBanner>{t('companies.overview.readOnlyHint')}</ReadOnlyBanner>
      )}

      {(
        <>
      <OverviewSection
        icon={Archive}
        eyebrow={t('companies.overview.retentionEyebrow')}
        title={t('companies.overview.retentionTitle')}
        description={t('companies.overview.retentionDescription')}
        tone="violet"
      >
        <div className="grid gap-2.5 sm:grid-cols-3">
          <SettingTile
            icon={ScrollText}
            label={t('settings.company.auditRetention.label')}
            value={formatRetentionDays(settings.retention.auditDays, t, 'audit')}
            tone="violet"
          />
          <SettingTile
            icon={History}
            label={t('settings.company.orderHistoryRetention.label')}
            value={formatRetentionDays(
              settings.retention.orderHistoryDays,
              t,
              'orderHistory',
            )}
            tone="blue"
          />
          <SettingTile
            icon={PhoneCall}
            label={t('companies.overview.recordingRetention')}
            value={formatRetentionDays(
              settings.retention.recordingDays,
              t,
              'recording',
            )}
            tone="teal"
          />
        </div>
      </OverviewSection>

      <OverviewSection
        icon={ShieldCheck}
        eyebrow={t('companies.overview.workRulesEyebrow')}
        title={t('companies.overview.workRulesTitle')}
        description={t('companies.overview.workRulesDescription')}
        tone="blue"
      >
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-[11px] font-medium text-muted-foreground">
              {t('companies.overview.intakeRolesLabel')}
              {intakeRoles.length === 0
                ? ` · ${t('companies.overview.intakeRolesAdminOnly')}`
                : ''}
            </p>
            <div className="flex flex-wrap gap-2">
              <RoleChip
                role="company_admin"
                label={roles.company_admin}
                hint={t('settings.company.intakeRoles.alwaysOn')}
              />
              {intakeRoles.map((role) => (
                <RoleChip key={role} role={role} label={roles[role] ?? role} />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-medium text-muted-foreground">
              {t('companies.overview.fieldRulesLabel')}
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {LOCATION_FIELDS.map((code) => (
                <FieldModeTile
                  key={code}
                  fieldCode={code}
                  label={t(`settings.company.fieldRules.fields.${code}.label`)}
                  mode={settings.workRules.fieldRules[code] ?? 'required'}
                  modeLabel={t(
                    `settings.company.fieldRules.modes.${settings.workRules.fieldRules[code] ?? 'required'}`,
                  )}
                />
              ))}
            </div>
          </div>
        </div>
      </OverviewSection>

      <div className="grid gap-4 xl:grid-cols-2">
        <OverviewSection
          icon={Wallet}
          eyebrow={t('companies.overview.financeEyebrow')}
          title={t('companies.overview.financeTitle')}
          tone="amber"
        >
          <div className="grid gap-2.5 sm:grid-cols-2">
            <SettingTile
              icon={HandCoins}
              label={t('settings.company.waiver.maxLabel')}
              value={formatMoney(settings.finance.waiverMaxAmount)}
              tone="amber"
            />
            <SettingTile
              icon={Receipt}
              label={t('settings.company.waiver.thresholdLabel')}
              value={formatMoney(settings.finance.waiverCommentThreshold)}
              tone="amber"
            />
            <SettingTile
              icon={PhoneCall}
              label={t('settings.company.qualityCall.title')}
              value={
                settings.quality.qualityCallEnabled
                  ? t('companies.overview.enabled')
                  : t('companies.overview.disabled')
              }
              tone={settings.quality.qualityCallEnabled ? 'green' : 'default'}
            />
            <SettingTile
              icon={Timer}
              label={t('companies.overview.graceDays')}
              value={t('companies.overview.retentionDays', { days: graceDays })}
              tone="blue"
            />
          </div>
        </OverviewSection>

        <OverviewSection
          icon={Bell}
          eyebrow={t('companies.overview.notificationsEyebrow')}
          title={t('companies.overview.notificationsTitle')}
          description={t('companies.overview.notificationsDescription')}
          tone="violet"
        >
          <div className="grid gap-2.5 sm:grid-cols-2">
            <SettingTile
              icon={Bell}
              label={t('companies.overview.notificationsCustomized')}
              value={
                notifications.customizedTopicCount === 0
                  ? t('companies.overview.notificationsDefault')
                  : t('companies.overview.notificationsCustomizedCount', {
                      count: notifications.customizedTopicCount,
                      total: notifications.totalTopics,
                    })
              }
              tone={
                notifications.customizedTopicCount > 0 ? 'violet' : 'default'
              }
            />
            <SettingTile
              icon={ShieldAlert}
              label={t('companies.overview.notificationsDisabled')}
              value={
                notifications.disabledChannelCount === 0
                  ? t('companies.overview.notificationsAllOn')
                  : t('companies.overview.notificationsDisabledCount', {
                      count: notifications.disabledChannelCount,
                    })
              }
              tone={
                notifications.disabledChannelCount > 0 ? 'amber' : 'green'
              }
            />
          </div>
        </OverviewSection>
      </div>

        </>
      )}

      {(
        <>
      <OverviewSection
        icon={ScrollText}
        eyebrow={t('companies.overview.auditEyebrow')}
        title={t('companies.overview.auditTitle')}
        description={t('companies.overview.auditDescription')}
        tone="violet"
      >
        {recentSettingsChanges.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('companies.overview.auditEmpty')}
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border/45">
            {recentSettingsChanges.map((row, index) => {
              const preview = auditPreviewLine(row, t, formatDateTime, roles);
              return (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setAuditRow(row)}
                  className={cn(
                    'flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors',
                    'hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none',
                    index > 0 && 'border-t border-border/40',
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant="muted"
                        className="h-5 px-1.5 text-[10px] font-normal"
                      >
                        {t(`auditHub.domain.entity.${row.entityType}`)}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="h-5 px-1.5 text-[10px] font-normal"
                      >
                        {t(`auditHub.domain.action.${row.action}`)}
                      </Badge>
                    </div>
                    <p className="truncate text-sm font-medium leading-snug">
                      {row.actorName?.trim() ||
                        t('companies.overview.auditUnknownActor')}
                      {row.actorRole
                        ? ` · ${roles[row.actorRole] ?? row.actorRole}`
                        : ''}
                    </p>
                    {preview ? (
                      <p className="truncate text-[12px] text-muted-foreground">
                        {preview}
                      </p>
                    ) : (
                      <p className="text-[12px] text-muted-foreground">
                        {t('companies.overview.auditOpenHint')}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-[11px] tabular-nums text-muted-foreground">
                      {formatDateTime(row.createdAt)}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[11px] text-primary/80">
                      {t('companies.overview.auditView')}
                      <ChevronRight className="size-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </OverviewSection>

        </>
      )}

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
