import { useState } from 'react';
import { ChevronRight, History } from 'lucide-react';
import { DetailSection } from '@/components/common';
import { Button } from '@/components/ui/button';
import type { CompanyOverview } from '@/modules/companies';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { cn } from '@/lib/utils';
import { CompanyAuditChangeDialog } from './CompanyAuditChangeDialog';
import { auditPreviewLine, type OverviewAuditRow } from './audit-format';

const AUDIT_PREVIEW = 5;

/**
 * Rahbar sozlamalarining o'zgarish tarixi — kim, qachon, nimani.
 * «Korxona sozlamalari» tabidan qolgan yagona qism (2026-12-05, egasi: tab
 * kerak emas). Tab rahbar sozlamalarining bir qismini faqat o'qish uchun
 * ko'rsatardi — ko'rinmagan sozlama «yo'q»dek tuyulardi, to'liq nusxa esa
 * har yangi sozlamada ikki joyda yuritilishi kerak edi (rad etildi). Tarix
 * esa boshqa joyda yo'q: «Platforma jurnali» faqat super admin amallarini
 * yozadi — shuning uchun «Umumiy»ga ko'chdi.
 */
export function CompanySettingsLog({ overview }: { overview: CompanyOverview }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles } = useLabels();
  const [auditRow, setAuditRow] = useState<OverviewAuditRow | null>(null);
  const [allAudit, setAllAudit] = useState(false);
  const { recentSettingsChanges } = overview;
  const auditRows = allAudit
    ? recentSettingsChanges
    : recentSettingsChanges.slice(0, AUDIT_PREVIEW);

  return (
    <>
      <DetailSection
        icon={History}
        tone="violet"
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
    </>
  );
}
