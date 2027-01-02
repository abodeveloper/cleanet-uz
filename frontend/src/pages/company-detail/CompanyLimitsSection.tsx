import { useState } from 'react';
import { Gauge, MessageSquareText, Sparkles, type LucideIcon } from 'lucide-react';
import { ConfirmDialog, DetailSection } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { RAHMAT_ICON } from '@/lib/online-pay-brands';
import { useCompanySms, useSetCompanyRahmat } from '@/modules/companies';
import { usePlatformSettings } from '@/modules/platform-settings';
import { useCompanySmsBalance } from '@/modules/sms-balance';
import { CompanyAiCard } from './CompanyAiCard';
import { CompanySmsCard } from './CompanySmsCard';

/** Ikonka rangi «Hamma imkoniyatlar»dagi guruh rangi bilan bir xil (AI — binafsha, SMS — sariq). */
const ROW_TONE: Record<LimitsPanel, string> = {
  ai: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
  sms: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
};

export type LimitsPanel = 'ai' | 'sms';

export type CompanyAiLimits = {
  enabled: boolean;
  monthlyUsd: number | null;
  planMonthlyUsd: number | null;
  dailyUser: number | null;
  planDailyUser: number | null;
  talkMinutes: number;
  ownKey: boolean;
};

/** Rahmat: Cleanet ruxsati va rahbar mijozlarga yoqqani. */
export type CompanyRahmatState = { allowed: boolean; enabled: boolean };

/** Yon oyna ichidagi karta: ramka va soyasiz, sarlavhasi «×» ostiga kirmaydi. */
const IN_SHEET = 'rounded-none border-0 shadow-none [&>*:first-child]:pr-14';

/** Korxona → tarif → platforma: birinchi berilgani ishlaydi; 0 — cheklanmagan. */
const effective = (own: number | null, plan: number | null, platform: number | null | undefined) =>
  own ?? plan ?? platform ?? null;

/**
 * Chegaralar — AI, SMS va SMS balansi bittadan qatorda: hozirgi holat
 * so'z bilan, tahrir yon oynada (2026-12-05, «Tariflar» bilan bir naqsh).
 * Ilgari uchta katta karta ketma-ket turardi va «Imkoniyatlar» tabi
 * ~3 800 pikselga cho'zilardi. Kartalarning o'zi o'zgarmagan — oyna ichida.
 */
export function CompanyLimitsSection({
  id,
  ai,
  rahmat,
  open,
  onOpenChange,
}: {
  id: string;
  ai?: CompanyAiLimits;
  rahmat?: CompanyRahmatState;
  open: LimitsPanel | null;
  onOpenChange: (panel: LimitsPanel | null) => void;
}) {
  const { t } = useTranslation();
  const { data: platform } = usePlatformSettings(true);
  const { data: sms } = useCompanySms(id);
  const { data: balance } = useCompanySmsBalance(id);

  const unlimited = t('companies.ai.unlimited');
  const aiValue = (() => {
    if (!ai) return null;
    if (!ai.enabled) return { text: t('companies.detail.limits.off'), muted: true };
    if (ai.ownKey) return { text: t('companies.detail.limits.ownKey'), muted: false };
    const usd = effective(ai.monthlyUsd, ai.planMonthlyUsd, platform?.aiMonthlyCompanyUsd);
    const daily = effective(ai.dailyUser, ai.planDailyUser, platform?.aiDailyUserLimit);
    return {
      text: t('companies.detail.limits.aiLine', {
        usd: usd ? `$${formatNumber(usd)}` : unlimited,
        daily: daily ? formatNumber(daily) : unlimited,
      }),
      muted: false,
    };
  })();

  const smsValue = (() => {
    if (!sms) return null;
    if (!sms.allowed) return { text: t('companies.sms.notAllowed'), muted: true };
    // Balans endi SMS oynasining ichida — qatorda ham bir so'z bilan.
    const money = formatMoney(balance?.balance ?? 0);
    if (sms.billing === 'at_cost') {
      return { text: t('companies.detail.limits.smsAtCost', { balance: money }), muted: false };
    }
    return {
      text: t('companies.detail.limits.smsLine', {
        used: formatNumber(sms.used),
        limit: sms.limit ? formatNumber(sms.limit) : unlimited,
        balance: money,
      }),
      muted: false,
    };
  })();

  const rows: { key: LimitsPanel; icon: LucideIcon; title: string; value: { text: string; muted: boolean } | null }[] = [
    { key: 'ai', icon: Sparkles, title: t('companies.ai.title'), value: aiValue },
    { key: 'sms', icon: MessageSquareText, title: t('companies.sms.title'), value: smsValue },
  ];

  return (
    <>
      <DetailSection icon={Gauge} tone="amber" title={t('companies.detail.limits.title')} description={t('companies.detail.limits.hint')}>
        <ul className="-mx-4 -mb-4 divide-y divide-border/60 border-t border-border/60 sm:-mx-5 sm:-mb-5">
          {rows.map((row) => (
            <li key={row.key} className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', ROW_TONE[row.key])}>
                <row.icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{row.title}</p>
                <p className={cn('text-sm', row.value?.muted ? 'text-muted-foreground' : 'text-foreground/80')}>
                  {row.value?.text ?? '…'}
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => onOpenChange(row.key)} disabled={row.key === 'ai' && !ai}>
                {t('common.actions.edit')}
              </Button>
            </li>
          ))}
          {rahmat && <RahmatRow id={id} state={rahmat} />}
        </ul>
      </DetailSection>

      <Sheet open={open !== null} onOpenChange={(next) => !next && onOpenChange(null)}>
        <SheetContent
          side="right"
          className="w-full gap-0 overflow-y-auto bg-card p-0 text-foreground sm:max-w-xl"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          {/* Sarlavhani kartaning o'zi ko'rsatadi; bu — ekran o'quvchisi uchun. */}
          <SheetTitle className="sr-only">
            {open ? rows.find((r) => r.key === open)?.title : ''}
          </SheetTitle>
          {/* Karta oynaning O'ZI: ramkasi yo'q (aks holda o'ngda ortiqcha chiziq),
              «×» uchun joy faqat sarlavhada — butun balandlikda bo'sh yo'lak emas. */}
          <div>
            {open === 'ai' && ai && (
              <CompanyAiCard
                id={id}
                className={IN_SHEET}
                enabled={ai.enabled}
                monthlyUsd={ai.monthlyUsd}
                planMonthlyUsd={ai.planMonthlyUsd}
                dailyUser={ai.dailyUser}
                planDailyUser={ai.planDailyUser}
                talkMinutes={ai.talkMinutes}
                ownKey={ai.ownKey}
              />
            )}
            {open === 'sms' && <CompanySmsCard id={id} className={IN_SHEET} />}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

/**
 * Rahmat ruxsati — bitta o'chirgich, oynasiz: kalitlarni rahbar o'zi kiritadi.
 * Mijozlarga yoqilgan korxonada yopish tasdiq so'raydi: tugma darhol yo'qoladi.
 */
function RahmatRow({ id, state }: { id: string; state: CompanyRahmatState }) {
  const { t } = useTranslation();
  const save = useSetCompanyRahmat(id);
  const [confirm, setConfirm] = useState(false);
  const status = !state.allowed ? 'closed' : state.enabled ? 'live' : 'open';
  return (
    <li className="flex items-center gap-3 px-4 py-3 sm:px-5">
      <img src={RAHMAT_ICON} alt="" className="size-8 shrink-0 rounded-lg" draggable={false} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{t('companies.detail.limits.rahmat.title')}</p>
        <p className={cn('text-sm', state.allowed ? 'text-foreground/80' : 'text-muted-foreground')}>
          {t(`companies.detail.limits.rahmat.${status}`)}
        </p>
      </div>
      <Switch
        checked={state.allowed}
        disabled={save.isPending}
        onCheckedChange={(next) => (!next && state.enabled ? setConfirm(true) : save.mutate(next))}
        aria-label={t('companies.detail.limits.rahmat.title')}
      />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t('companies.detail.limits.rahmat.closeTitle')}
        description={t('companies.detail.limits.rahmat.closeText')}
        confirmLabel={t('companies.detail.limits.rahmat.closeConfirm')}
        confirmVariant="destructive"
        isLoading={save.isPending}
        onConfirm={() => save.mutate(false, { onSuccess: () => setConfirm(false) })}
      />
    </li>
  );
}
