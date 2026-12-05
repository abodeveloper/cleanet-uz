import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, ChevronRight, Circle, Hourglass, MessageSquareText, Plus, Send, UserCheck, Users, Wallet } from 'lucide-react';
import { EmptyState, InfoCallout, LoadingState, PageHeader } from '@/components/common';
import { promoSmsEmptyScene } from '@/components/illustrations';
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common/segment-tabs';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MetricCard } from '@/pages/dashboard/_components';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { tashkentDateKey } from '@/modules/announcements';
import {
  usePromoSmsCampaigns,
  usePromoSmsOverview,
  usePromoSmsTemplates,
  type PromoSmsCampaign,
} from '@/modules/promo-sms';
import { CampaignStatusBadge, useAudienceLabel } from './promo-sms-parts';
import { PromoSmsRulesTab } from './PromoSmsRulesTab';
import { PromoSmsTemplatesTab } from './PromoSmsTemplatesTab';

/**
 * «SMS xabarnoma» — ikki bo'lim: TARQATMALAR (yuborilgan va rejadagi) va
 * MATNLAR (moderatsiya). Matn bir marta tasdiqlanadi, tarqatma faqat
 * tasdiqlangan matndan ochiladi — qoralama tarqatma yo'q.
 */
export function PromoSmsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab = raw === 'texts' || raw === 'rules' ? raw : 'campaigns';
  const overview = usePromoSmsOverview();
  const campaigns = usePromoSmsCampaigns();
  const templates = usePromoSmsTemplates();
  const o = overview.data;
  const off = o?.available === false;
  // Shu oy (Toshkent) YETKAZILGAN SMS — ro'yxatdagi tarqatmalardan. «Ketdi»
  // emas: karta «yetkazildi» deydi, ketgan-u yetmaganlar va noma'lumlar kirmaydi.
  const [monthKey] = useState(() => tashkentDateKey(new Date()).slice(0, 7));
  const deliveredThisMonth = (campaigns.data ?? [])
    .filter((c) => c.startedAt && tashkentDateKey(c.startedAt).slice(0, 7) === monthKey)
    .reduce((sum, c) => sum + c.delivered, 0);
  const hasCampaigns = (campaigns.data?.length ?? 0) > 0;
  const texts = templates.data ?? [];
  const approved = texts.filter((x) => x.moderation === 'approved' && !x.stale).length;
  const canSend = !off && approved > 0 && o?.rulesAccepted !== false;
  // Sarlavhadagi tugma faqat jo'natmalar bor va yuborish mumkin bo'lganda: bo'sh
  // sahifada keyingi to'g'ri qadamni «3 qadam» kartasi o'zi aytadi (takror tugma yo'q).
  const newButton = !hasCampaigns || !canSend ? undefined : (
    <Button asChild>
      <Link to="/promo-sms/new">
        <Plus className="size-4" />
        {t('smsCampaigns.new')}
      </Link>
    </Button>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('smsCampaigns.pageTitle')}
        description={t('smsCampaigns.pageSubtitle')}
        icon={MessageSquareText}
        action={newButton}
      />

      {off ? <InfoCallout tone="warning">{t('smsCampaigns.off')}</InfoCallout> : null}

      <Tabs value={tab} onValueChange={(v) => setParams(v === 'campaigns' ? {} : { tab: v }, { replace: true })}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="campaigns" className={segmentTabsTrigger}>
              {t('smsCampaigns.tabs.campaigns')}
              <span className={segmentTabsCountBadge}>{campaigns.data?.length ?? 0}</span>
            </TabsTrigger>
            <TabsTrigger value="texts" className={segmentTabsTrigger}>
              {t('smsCampaigns.tabs.texts')}
              <span className={segmentTabsCountBadge}>{templates.data?.length ?? 0}</span>
            </TabsTrigger>
            <TabsTrigger value="rules" className={segmentTabsTrigger}>
              {t('smsCampaigns.tabs.rules')}
              {/* Qabul qilinmagan — jo'natma ochilmaydi; nuqta e'tibor tortsin. */}
              {o?.rulesAccepted === false ? <span className="size-1.5 rounded-full bg-amber-500" aria-hidden /> : null}
            </TabsTrigger>
          </TabsList>
        </div>
      </Tabs>

      {tab === 'rules' ? (
        <PromoSmsRulesTab />
      ) : tab === 'texts' ? (
        <PromoSmsTemplatesTab />
      ) : (
        <>
          {/* Raqamlar birinchi jo'natmadan keyin — bo'sh sahifada «0 · 0 so'm · 0» shovqin edi. */}
          {o?.available && hasCampaigns ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <MetricCard
                label={t('smsCampaigns.metrics.consented')}
                value={formatNumber(o.consented)}
                icon={UserCheck}
                sub={
                  <span className="space-y-1">
                    {o.consentedBySource ? (
                      <span className="block text-muted-foreground">
                        {t('smsCampaigns.metrics.bySource', o.consentedBySource)}
                      </span>
                    ) : null}
                    <Link to="/customers?promoSms=yes" className="font-medium text-primary hover:underline">
                      {t('smsCampaigns.people.allConsented')} →
                    </Link>
                  </span>
                }
              />
              <MetricCard
                label={t('smsCampaigns.metrics.balance')}
                value={formatMoney(o.balance)}
                icon={Wallet}
                sub={
                  <span className="space-y-1">
                    {/* So'm emas, odam: «≈ N ta SMS». Zaxira bo'lsa — nega hammasi ishlatilmasligi. */}
                    <span className="block text-muted-foreground">
                      {t(o.serviceKeep ? 'smsCampaigns.metrics.balanceKeep' : 'smsCampaigns.metrics.balanceSms', {
                        count: formatNumber(
                          o.partCost ? Math.floor((o.spendable ?? o.balance) / o.partCost) : 0,
                        ),
                        keep: formatMoney(o.serviceKeep ?? 0),
                      })}
                    </span>
                    <Link to="/settings?tab=sms" className="font-medium text-primary hover:underline">
                      {t('smsCampaigns.topup')}
                    </Link>
                  </span>
                }
              />
              <MetricCard
                label={t('smsCampaigns.metrics.month')}
                value={formatNumber(deliveredThisMonth)}
                icon={Send}
                sub={t('smsCampaigns.metrics.monthHint')}
              />
            </div>
          ) : null}
          {campaigns.isLoading ? (
            <LoadingState />
          ) : !campaigns.data?.length ? (
            <EmptyState
              scene={promoSmsEmptyScene({ texts: texts.length, approved, consented: o?.consented ?? 0 })}
              title={t('smsCampaigns.setup.title')}
              description={t(`smsCampaigns.setup.hint.${setupStage({ rules: o?.rulesAccepted !== false, texts: texts.length, approved, consented: o?.consented ?? 0 })}`)}
              action={
                off ? undefined : (
                  <SetupSteps
                    rules={o?.rulesAccepted !== false}
                    rulesBy={o?.rulesAcceptedByName ?? null}
                    texts={texts.length}
                    approved={approved}
                    consented={o?.consented ?? 0}
                  />
                )
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">{t('smsCampaigns.textLabel')}</TableHead>
                    <TableHead className="w-48">{t('smsCampaigns.templates.col.date')}</TableHead>
                    <TableHead className="w-40">{t('smsCampaigns.cols.result')}</TableHead>
                    <TableHead className="w-32 text-right">{t('smsCampaigns.cols.price')}</TableHead>
                    <TableHead className="w-36">{t('smsCampaigns.templates.col.status')}</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {campaigns.data.map((c) => (
                    <CampaignRow key={c.id} c={c} />
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function CampaignRow({ c }: { c: PromoSmsCampaign }) {
  const navigate = useNavigate();
  const { formatDateTime } = useFormatDate();
  const audienceLabel = useAudienceLabel();
  const when = c.status === 'scheduled' ? c.sendAt : (c.startedAt ?? c.sendAt);
  const sentOrSending = c.status === 'sending' || c.status === 'sent';

  return (
    <TableRow className="group cursor-pointer" onClick={() => navigate(`/promo-sms/${c.id}`)}>
      {/* «Kimga» matn ostida: alohida ustun 220px olib, sanani ikki qatorga sindirardi (2026-12-01). */}
      <TableCell className="py-3.5 pl-5">
        <Link to={`/promo-sms/${c.id}`} className="line-clamp-2 whitespace-normal text-sm font-medium leading-snug group-hover:text-primary">
          {c.text}
        </Link>
        <p className="mt-1 flex items-center gap-1.5 whitespace-normal text-xs text-muted-foreground">
          <Users className="size-3.5 shrink-0" aria-hidden />
          {audienceLabel(c.audience)}
        </p>
      </TableCell>
      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{when ? formatDateTime(when) : '—'}</TableCell>
      <TableCell>
        {sentOrSending && c.sent > 0 ? (
          <div className="space-y-1.5">
            <p className="text-sm tabular-nums">
              <span className="font-semibold">{formatNumber(c.delivered)}</span>
              <span className="text-muted-foreground"> / {formatNumber(c.sent)}</span>
            </p>
            {/* Yetkazilgan ulushi — raqamdan tezroq o'qiladi; bitta rang. */}
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${Math.min(100, Math.round((c.delivered / c.sent) * 100))}%` }}
              />
            </div>
          </div>
        ) : (
          <span className="text-sm text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap text-right text-sm tabular-nums">
        {c.cost != null ? (
          <span className="font-medium">{formatMoney(c.cost)}</span>
        ) : c.reserved > 0 ? (
          <span className="text-muted-foreground">~{formatMoney(c.reserved)}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell>
        <CampaignStatusBadge c={c} withReason />
      </TableCell>
      <TableCell>
        <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
      </TableCell>
    </TableRow>
  );
}

type SetupStage = 'rules' | 'text' | 'moderation' | 'consent' | 'ready';

/** Birinchi jo'natmagacha qaysi qadam navbatda (tartib — `SetupSteps` bilan bir). */
function setupStage(s: { rules: boolean; texts: number; approved: number; consented: number }): SetupStage {
  if (!s.rules) return 'rules';
  if (s.texts === 0) return 'text';
  if (s.approved === 0) return 'moderation';
  if (s.consented === 0) return 'consent';
  return 'ready';
}

/**
 * Bo'sh sahifa — birinchi jo'natmagacha 3 qadam, har birining holati va
 * BITTA asosiy tugma (keyingi to'g'ri qadam). Rejected (2026-11-30, rahbar):
 * nol raqamli kartalar va matn yo'q bo'lsa ham bosiladigan «Yangi SMS jo'natma».
 */
function SetupSteps(p: { rules: boolean; rulesBy: string | null; texts: number; approved: number; consented: number }) {
  const { t } = useTranslation();
  const stage = setupStage(p);
  const rows: { key: string; done: boolean; wait?: boolean; label: string; note?: string; to?: string; go?: string }[] = [
    {
      key: 'rules',
      done: p.rules,
      label: t(p.rules ? 'smsCampaigns.setup.rulesDone' : 'smsCampaigns.setup.rules'),
      note: p.rules && p.rulesBy ? p.rulesBy : undefined,
      to: '/promo-sms?tab=rules',
      go: t('smsCampaigns.setup.goRules'),
    },
    {
      key: 'text',
      done: p.approved > 0,
      wait: p.texts > 0 && p.approved === 0,
      label:
        p.approved > 0
          ? t('smsCampaigns.setup.textDone', { count: p.approved })
          : p.texts > 0
            ? t('smsCampaigns.setup.textModeration')
            : t('smsCampaigns.setup.text'),
      to: '/promo-sms?tab=texts',
      go: t('smsCampaigns.setup.goText'),
    },
    {
      key: 'consent',
      done: p.consented > 0,
      label:
        p.consented > 0
          ? t('smsCampaigns.setup.consentDone', { count: p.consented })
          : t('smsCampaigns.setup.consent'),
      note: p.consented > 0 ? undefined : t('smsCampaigns.setup.consentHint'),
    },
  ];
  const next = rows.find((r) => !r.done && !r.wait && r.to);
  return (
    <div className="mx-auto w-full max-w-md space-y-4 text-left">
      <ol className="space-y-2.5">
        {rows.map((r) => {
          const Icon = r.done ? Check : r.wait ? Hourglass : Circle;
          return (
            <li key={r.key} className="flex items-start gap-2.5 text-sm">
              <Icon
                className={cn(
                  'mt-0.5 size-4 shrink-0',
                  r.done ? 'text-primary' : r.wait ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground',
                )}
              />
              <span className={cn('min-w-0', r.done && 'text-muted-foreground')}>
                <span className={cn(!r.done && next?.key === r.key && 'font-medium')}>{r.label}</span>
                {r.note ? <span className="block text-xs text-muted-foreground">{r.note}</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex justify-center">
        {stage === 'ready' ? (
          <Button asChild>
            <Link to="/promo-sms/new">
              <Plus className="size-4" />
              {t('smsCampaigns.new')}
            </Link>
          </Button>
        ) : next ? (
          <Button asChild>
            <Link to={next.to!}>{next.go}</Link>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
