import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Circle, Hourglass, MessageSquareText, Plus } from 'lucide-react';
import { EmptyState, InfoCallout, LoadingState, PageHeader } from '@/components/common';
import { promoSmsEmptyScene } from '@/components/illustrations';
import { Button } from '@/components/ui/button';
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common/segment-tabs';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { tashkentDateKey } from '@/modules/announcements';
import {
  promoSmsHeld,
  usePromoSmsCampaigns,
  usePromoSmsOverview,
  usePromoSmsTemplates,
  type PromoSmsOverview,
} from '@/modules/promo-sms';
import { PromoSmsCampaigns } from './PromoSmsCampaigns';
import { PromoSmsRulesTab } from './PromoSmsRulesTab';
import { PromoSmsTemplatesTab } from './PromoSmsTemplatesTab';
import { promoSmsLeft } from './promo-sms-money';
import { SmsBalanceActions } from '@/components/notifications/SmsBalanceActions';
import { useSmsPaidReturn } from '@/modules/sms-balance';
import { ConsentGrowSheet, PromoSmsStatusStrip } from './PromoSmsStatus';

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
  // Click'dan shu sahifaga qaytdi (to'ldirish shu yerda boshlangan).
  const smsPaid = useSmsPaidReturn();
  // Yakuniy narx kelib pul qaytsa — balans kartasi ham o'zi yangilansin.
  const heldCount = (campaigns.data ?? []).filter(promoSmsHeld).length;
  const refetchOverview = overview.refetch;
  const prevHeld = useRef(heldCount);
  useEffect(() => {
    if (heldCount < prevHeld.current) void refetchOverview();
    prevHeld.current = heldCount;
  }, [heldCount, refetchOverview]);
  const templates = usePromoSmsTemplates();
  const o = overview.data;
  const off = o?.available === false;
  // Shu oy (Toshkent) YETKAZILGAN SMS — ro'yxatdagi tarqatmalardan. «Ketdi»
  // emas: karta «yetkazildi» deydi, ketgan-u yetmaganlar va noma'lumlar kirmaydi.
  const [monthKey] = useState(() => tashkentDateKey(new Date()).slice(0, 7));
  const deliveredThisMonth = (campaigns.data ?? [])
    .filter((c) => c.startedAt && tashkentDateKey(c.startedAt).slice(0, 7) === monthKey)
    .reduce((sum, c) => sum + c.delivered, 0);
  const spentThisMonth = (campaigns.data ?? [])
    .filter((c) => c.startedAt && tashkentDateKey(c.startedAt).slice(0, 7) === monthKey)
    .reduce((sum, c) => sum + (c.cost ?? 0), 0);
  // Yakuniy narxi hali aniqlanmagan — ushlab turilgan pul. Usiz karta
  // «Sarflandi: 0 so'm» der edi, balansdan esa pul ketgan (owner 2026-12-06).
  const heldThisMonth = (campaigns.data ?? [])
    .filter((c) => c.startedAt && tashkentDateKey(c.startedAt).slice(0, 7) === monthKey)
    .filter((c) => c.cost == null && (c.status === 'sending' || c.status === 'sent'))
    .reduce((sum, c) => sum + (c.reserved ?? 0), 0);
  const hasCampaigns = (campaigns.data?.length ?? 0) > 0;
  // Hali birortasi ketmagan (faqat rejada) — «0 ta SMS, sarf 0 so'm» hech narsa demaydi.
  const hasStarted = (campaigns.data ?? []).some((c) => c.startedAt);
  const smsLeft = promoSmsLeft(o);
  const texts = templates.data ?? [];
  const approved = texts.filter((x) => x.moderation === 'approved' && !x.stale).length;
  const canSend = !off && approved > 0 && o?.rulesAccepted !== false;
  // Faqat «Jo'natmalar» da: «Matnlar» ning o'z yashil tugmasi bor, «Qoidalar» esa
  // o'qish uchun — ikkita asosiy tugma yonma-yon turardi (2026-12-23).
  // Sarlavhadagi tugma faqat jo'natmalar bor va yuborish mumkin bo'lganda: bo'sh
  // sahifada keyingi to'g'ri qadamni «3 qadam» kartasi o'zi aytadi (takror tugma yo'q).
  const setupInput = {
    rules: o?.rulesAccepted !== false,
    texts: texts.length,
    approved,
    consented: o?.consented ?? 0,
    smsLeft,
    keep: o?.serviceKeep ?? 0,
  };
  const setupHint = (stage: SetupStage) =>
    stage === 'balance' ? t('smsCampaigns.hub.setupHintBalance') : t(`smsCampaigns.setup.hint.${stage}`);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('smsCampaigns.pageTitle')}
        description={t('smsCampaigns.pageSubtitle')}
        icon={MessageSquareText}
        primary={tab === 'campaigns' && hasCampaigns && canSend ? { label: t('smsCampaigns.new'), shortLabel: t('common.actions.new'), icon: Plus, to: '/promo-sms/new' } : null}
      />

      {off ? <InfoCallout tone="warning">{t('smsCampaigns.off')}</InfoCallout> : null}
      {smsPaid ? <InfoCallout tone="info">{t('smsBalance.paid')}</InfoCallout> : null}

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
          {o?.available ? (
            <PromoSmsStatusStrip o={o} month={hasStarted ? { delivered: deliveredThisMonth, spent: spentThisMonth, held: heldThisMonth } : null} />
          ) : null}
          {campaigns.isLoading ? (
            <LoadingState />
          ) : !campaigns.data?.length ? (
            <EmptyState
              scene={promoSmsEmptyScene({ texts: texts.length, approved, consented: o?.consented ?? 0 })}
              title={t('smsCampaigns.hub.setupTitle')}
              description={setupHint(setupStage(setupInput))}
              action={
                off ? undefined : (
                  <SetupSteps {...setupInput} rulesBy={o?.rulesAcceptedByName ?? null} overview={o} />
                )
              }
            />
          ) : (
            <PromoSmsCampaigns campaigns={campaigns.data} />
          )}
        </>
      )}
    </div>
  );
}

type SetupStage = 'rules' | 'text' | 'moderation' | 'consent' | 'balance' | 'ready';
type SetupInput = { rules: boolean; texts: number; approved: number; consented: number; smsLeft: number; keep: number };

/** Birinchi jo'natmagacha qaysi qadam navbatda (tartib — `SetupSteps` bilan bir). */
function setupStage(s: SetupInput): SetupStage {
  if (!s.rules) return 'rules';
  if (s.texts === 0) return 'text';
  if (s.approved === 0) return 'moderation';
  if (s.consented === 0) return 'consent';
  // Hamma roziga bir martalik (1 SMS'lik) jo'natma yetsin — aks holda forma
  // «yetmaydi» deb to'xtatadi; rahbar buni boshidan bilsin (2026-12-06).
  if (s.smsLeft < s.consented) return 'balance';
  return 'ready';
}

/**
 * Bo'sh sahifa — birinchi jo'natmagacha 4 qadam (balans — 2026-12-06), har birining holati va
 * BITTA asosiy tugma (keyingi to'g'ri qadam). Rejected (2026-11-30, rahbar):
 * nol raqamli kartalar va matn yo'q bo'lsa ham bosiladigan «Yangi SMS jo'natma».
 */
function SetupSteps(p: SetupInput & { rulesBy: string | null; overview: PromoSmsOverview | undefined }) {
  const { t } = useTranslation();
  const [grow, setGrow] = useState(false);
  const stage = setupStage(p);
  // Rozi mijoz bo'lmasa «hammasiga yetadimi» degan savolning o'zi yo'q: ilgari
  // balansda pul bo'lsa ham «rozilarning hammasiga yetmaydi» derdi (2026-12-23).
  const nobody = p.consented === 0;
  const balanceDone = nobody ? p.smsLeft > 0 : p.smsLeft >= p.consented;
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
      to: 'grow',
      go: t('smsCampaigns.hub.grow.title'),
    },
    {
      key: 'balance',
      done: balanceDone,
      label:
        nobody && !balanceDone
          ? t('smsCampaigns.hub.goBalance')
          : t(
              nobody
                ? 'smsCampaigns.hub.setupBalanceHas'
                : balanceDone
                  ? 'smsCampaigns.hub.setupBalanceDone'
                  : 'smsCampaigns.hub.setupBalance',
              { count: formatNumber(p.smsLeft) },
            ),
      // Nega yetmaydi — balansning bir qismi buyurtma SMS'lariga qoladi.
      note:
        p.keep > 0 && !balanceDone
          ? t('smsCampaigns.hub.status.keep', { keep: formatMoney(p.keep) })
          : undefined,
      to: 'topup',
      go: t('smsCampaigns.hub.goBalance'),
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
        ) : next?.key === 'balance' ? (
          // To'ldirish shu yerda ochiladi — «Obuna» ga olib ketmaydi (2026-12-06).
          <SmsBalanceActions primaryLabel={next.go} />
        ) : next?.key === 'consent' ? (
          <Button onClick={() => setGrow(true)}>{next.go}</Button>
        ) : next ? (
          <Button asChild>
            <Link to={next.to!}>{next.go}</Link>
          </Button>
        ) : null}
      </div>
      {p.overview ? <ConsentGrowSheet open={grow} onOpenChange={setGrow} o={p.overview} /> : null}
    </div>
  );
}
