import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, ChevronRight, Circle, Hourglass, Plus } from 'lucide-react';
import { EmptyState, InfoCallout, LoadingState } from '@/components/common';
import { SmsSectionHeader } from '@/pages/sms/SmsSectionHeader';
import { promoSmsEmptyScene } from '@/components/illustrations';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { tashkentDateKey } from '@/modules/announcements';
import {
  promoSmsHeld,
  usePromoSmsCampaigns,
  usePromoSmsOverview,
  usePromoSmsTemplates,
  type PromoSmsCampaign,
} from '@/modules/promo-sms';
import { CampaignStatusBadge, useAudienceLabel } from './promo-sms-parts';
import { PromoSmsRulesTab } from './PromoSmsRulesTab';
import { PromoSmsTemplatesTab } from './PromoSmsTemplatesTab';
import { promoSmsLeft } from './promo-sms-money';
import { SmsBalanceActions } from '@/components/notifications/SmsBalanceActions';
import { useSmsPaidReturn } from '@/modules/sms-balance';
import { PromoSmsStatusStrip } from './PromoSmsStatus';

/**
 * «SMS xabarnoma» — ikki bo'lim: TARQATMALAR (yuborilgan va rejadagi) va
 * MATNLAR (moderatsiya). Matn bir marta tasdiqlanadi, tarqatma faqat
 * tasdiqlangan matndan ochiladi — qoralama tarqatma yo'q.
 */
/**
 * Ichki tablar — kichik, chap tomonda: ustidagi «SMS» bo'limi tablari bilan
 * aralashmasin (maket 2026-12-06; katta yashil segment ikki daraja tabni bir
 * xil og'irlikda ko'rsatardi).
 */
const innerShell =
  'w-max max-w-full rounded-lg bg-card p-1 shadow-[var(--shadow-card)] ring-1 ring-border/40 dark:bg-muted/40 dark:ring-white/15';
const innerList = 'h-auto flex-row gap-1 overflow-x-auto bg-transparent p-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';
const innerTrigger =
  'group flex-none gap-1.5 rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground data-[state=active]:bg-muted data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:shadow-none dark:text-foreground/60 dark:data-[state=active]:bg-white/10 dark:data-[state=active]:text-foreground';
const innerBadge = 'text-xs tabular-nums text-muted-foreground';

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
  const smsLeft = promoSmsLeft(o);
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
      {/* «SMS» bo'limining «Xabarnomalar» tabi; ichki tablar quyida. */}
      <SmsSectionHeader action={newButton} />

      {off ? <InfoCallout tone="warning">{t('smsCampaigns.off')}</InfoCallout> : null}
      {smsPaid ? <InfoCallout tone="info">{t('smsBalance.paid')}</InfoCallout> : null}

      <Tabs value={tab} onValueChange={(v) => setParams(v === 'campaigns' ? {} : { tab: v }, { replace: true })}>
        <div className={innerShell}>
          <TabsList className={innerList}>
            <TabsTrigger value="campaigns" className={innerTrigger}>
              {t('smsCampaigns.tabs.campaigns')}
              <span className={innerBadge}>{campaigns.data?.length ?? 0}</span>
            </TabsTrigger>
            <TabsTrigger value="texts" className={innerTrigger}>
              {t('smsCampaigns.tabs.texts')}
              <span className={innerBadge}>{templates.data?.length ?? 0}</span>
            </TabsTrigger>
            <TabsTrigger value="rules" className={innerTrigger}>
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
            <PromoSmsStatusStrip o={o} month={hasCampaigns ? { delivered: deliveredThisMonth, spent: spentThisMonth, held: heldThisMonth } : null} />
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
                  <SetupSteps {...setupInput} rulesBy={o?.rulesAcceptedByName ?? null} />
                )
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-72 pl-5">{t('smsCampaigns.textLabel')}</TableHead>
                    <TableHead className="w-32">{t('smsCampaigns.cols.when')}</TableHead>
                    <TableHead className="w-36">{t('smsCampaigns.cols.audience')}</TableHead>
                    <TableHead className="w-16 text-right">{t('smsCampaigns.cols.people')}</TableHead>
                    <TableHead className="w-44">{t('smsCampaigns.cols.result')}</TableHead>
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

/**
 * Jo'natmalar ro'yxati qatori (owner 2026-12-06 maketi): sana, guruh va
 * odamlar soni matn ostida bir qatorda; natija so'z bilan («2 tasiga yetdi»),
 * «yetdi / ketdi» kasri tushunarsiz edi. Yakuniy narx hali aniqlanmagan
 * bo'lsa summa ostida «ushlab turilibdi» — «~» belgisi hech narsa aytmasdi.
 */
function CampaignRow({ c }: { c: PromoSmsCampaign }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { formatDateTime } = useFormatDate();
  const audienceLabel = useAudienceLabel();
  const when = c.status === 'scheduled' ? c.sendAt : (c.startedAt ?? c.sendAt);
  const sentOrSending = c.status === 'sending' || c.status === 'sent';
  const pct = c.sent > 0 ? Math.min(100, Math.round((c.delivered / c.sent) * 100)) : 0;
  const people = sentOrSending ? c.sent : c.total;

  return (
    <TableRow className="group cursor-pointer" onClick={() => navigate(`/promo-sms/${c.id}`)}>
      <TableCell className="py-3.5 pl-5">
        <Link to={`/promo-sms/${c.id}`} className="whitespace-normal break-words text-sm font-medium leading-snug group-hover:text-primary">
          {c.text}
        </Link>
      </TableCell>
      {/* Har ma'lumot o'z ustunida (owner 2026-12-06: matn ostiga tiqilgan
          «sana · kimga · N kishi» qatori chalkash edi). */}
      <TableCell className="whitespace-normal text-sm tabular-nums">{when ? formatDateTime(when) : '—'}</TableCell>
      <TableCell className="whitespace-normal text-sm">{audienceLabel(c.audience)}</TableCell>
      <TableCell className="text-right text-sm tabular-nums">{people > 0 ? formatNumber(people) : '—'}</TableCell>
      <TableCell>
        {sentOrSending && c.sent > 0 ? (
          <div className="space-y-1.5">
            <p className="whitespace-nowrap text-sm">
              <span className="font-medium">{t('smsCampaigns.list.delivered', { count: c.delivered })}</span>
              <span className="text-muted-foreground"> · {pct}%</span>
            </p>
            <div className="h-1.5 w-32 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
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
          <>
            <span className="block font-medium">{formatMoney(c.reserved)}</span>
            <span className="text-xs text-amber-700 dark:text-amber-400">{t('smsCampaigns.list.held')}</span>
          </>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <CampaignStatusBadge c={c} withReason />
      </TableCell>
      <TableCell>
        <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
      </TableCell>
    </TableRow>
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
function SetupSteps(p: SetupInput & { rulesBy: string | null }) {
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
    {
      key: 'balance',
      done: p.consented > 0 && p.smsLeft >= p.consented,
      label: t(
        p.consented > 0 && p.smsLeft >= p.consented ? 'smsCampaigns.hub.setupBalanceDone' : 'smsCampaigns.hub.setupBalance',
        { count: formatNumber(p.smsLeft) },
      ),
      // Nega yetmaydi — balansning bir qismi buyurtma SMS'lariga qoladi.
      note:
        p.keep > 0 && !(p.consented > 0 && p.smsLeft >= p.consented)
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
        ) : next ? (
          <Button asChild>
            <Link to={next.to!}>{next.go}</Link>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
