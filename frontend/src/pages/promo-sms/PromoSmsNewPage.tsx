import { useEffect, useRef, useState } from 'react';
import { useLiftAiButton } from '@/components/common/useLiftAiButton';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarClock, Check, Clock, Crown, Send, ShoppingBag, UserMinus, UserPlus, Users, Wallet } from 'lucide-react';
import { ChoiceCards, ConfirmDialog, InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { PromoSmsLimitsPopover } from './PromoSmsLimits';
import { AudiencePeopleSheet } from './AudiencePeopleSheet';
import { PromoSmsSubHeader } from './promo-sms-parts';
import { TemplateDialog } from './PromoSmsTemplatesTab';
import { SmsBalanceActions } from '@/components/notifications/SmsBalanceActions';
import { tashkentDateKey, tashkentIso } from '@/modules/announcements';
import {
  isPromoSmsQuietHour,
  PROMO_SMS_SEND_HOURS,
  PROMO_AUDIENCE_KINDS,
  PROMO_INACTIVE_PRESETS,
  PROMO_INACTIVE_DAYS_DEFAULT,
  PROMO_INACTIVE_DAYS_MAX,
  PROMO_INACTIVE_DAYS_MIN,
  useCreatePromoCampaign,
  usePromoAudienceCounts,
  usePromoAudiencePreview,
  usePromoSmsOverview,
  usePromoSmsTemplates,
  type PromoAudience,
  type PromoAudienceKind,
} from '@/modules/promo-sms';

const AUDIENCE_ICONS: Record<PromoAudienceKind, typeof Users> = {
  all: Users,
  customers: ShoppingBag,
  prospects: UserPlus,
  inactive: Clock,
  regular: Crown,
  lapsed: UserMinus,
};

/**
 * Yangi tarqatma — uch qadam: ① tasdiqlangan matn, ② kimga, ③ qachon.
 * «Rejalashtirish» darhol rejaga qo'yadi (qoralama yo'q); «Hozir yuborish» —
 * qisqa tasdiqdan keyin (pul va SMS qaytmaydi).
 */
export function PromoSmsNewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const overview = usePromoSmsOverview();
  const templates = usePromoSmsTemplates();
  const create = useCreatePromoCampaign();
  const { formatDateTime } = useFormatDate();
  const approved = (templates.data ?? []).filter((x) => x.moderation === 'approved' && !x.stale);
  // Tekshiruvdagi matn ham ko'rinsin (tanlab bo'lmaydi): rahbar kecha yozgan
  // matnini qidirib, nega yo'qligini tushunmasdi (2026-12-06).
  const pending = (templates.data ?? []).filter((x) => x.moderation === 'moderation' || x.stale);
  const [textDialog, setTextDialog] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(params.get('template'));
  const template = approved.find((x) => x.id === picked) ?? (approved.length === 1 ? approved[0] : undefined);
  const [audience, setAudience] = useState<PromoAudience>({ kind: 'all' });
  // «Hozir» yarim daqiqada bir yangilanadi — forma ochiq turganda tanlangan soat o'tib ketishi mumkin.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [peopleOpen, setPeopleOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  useLiftAiButton(barRef);
  const [date, setDate] = useState(() => tashkentDateKey(new Date()));
  const [time, setTime] = useState('10:00');
  const preview = usePromoAudiencePreview(audience, template?.parts ?? 1);
  const counts = usePromoAudienceCounts(audience.days ?? PROMO_INACTIVE_DAYS_DEFAULT);
  const capped = preview.data?.capped ?? 0;
  const recipients = preview.data?.recipients ?? 0;
  const excluded = audience.exclude?.length ?? 0;
  const estimate = preview.data?.estimate ?? 0;
  const balance = overview.data?.balance ?? 0;
  // Buyurtma SMS'lari uchun zaxira xabarnomaga ishlatilmaydi (server ham shunday band qiladi).
  const keep = overview.data?.serviceKeep ?? 0;
  const spendable = overview.data?.spendable ?? balance;
  const enough = spendable >= estimate;
  const smsOff = overview.data?.available === false;
  // Bugungi o'tib ketgan soat: server uni jim «hozir»ga aylantirardi — rahbar
  // kechroq vaqt tanlaganini o'ylab qoladi.
  const pastTime = when === 'later' && new Date(tashkentIso(date, time)).getTime() <= now;
  // Qoidalar qabul qilinmagan — server ham rad etadi (`PROMO_SMS_RULES_NOT_ACCEPTED`).
  const rulesOk = overview.data?.rulesAccepted !== false;
  // Cleanet SMS xizmatida (Eskiz hisobi) pul yetmaydi — server ham yaratmaydi
  // (`PROMO_SMS_SERVICE_LIMIT`). Navbatga qo'yilmaydi: egasi 2026-12-06.
  const limited = preview.data?.serviceLimited === true;
  const ready = !!template && recipients > 0 && enough && !smsOff && !pastTime && rulesOk && !limited;
  // Qachon ketadi — bitta gap. «Hozir» kechqurun bosilsa server ertalab 09:00 ga
  // suradi: bu ham rejalashtirish (pul va ro'yxat o'shanda hisoblanadi).
  const quietNow = when === 'now' && isPromoSmsQuietHour(new Date(now));
  const scheduled = when === 'later' || quietNow;
  const whenLine =
    when === 'later'
      ? t('smsCampaigns.newForm.whenAt', { when: formatDateTime(tashkentIso(date, time)) })
      : quietNow
        ? t('smsCampaigns.send.nowQuiet')
        : t('smsCampaigns.newForm.whenNow');
  const perPerson = recipients > 0 ? estimate / recipients : (overview.data?.partCost ?? 0) * (template?.parts ?? 1);

  if (templates.isLoading || overview.isLoading) return <LoadingState />;

  const submit = () =>
    create.mutate(
      { templateId: template!.id, audience, sendAt: when === 'now' ? null : tashkentIso(date, time) },
      { onSuccess: (c) => navigate(`/promo-sms/${c.id}`, { replace: true }) },
    );

  return (
    <div className="space-y-5 pb-10">
      <PromoSmsSubHeader title={t('smsCampaigns.newTitle')} />

      {smsOff ? <InfoCallout tone="warning">{t('smsCampaigns.off')}</InfoCallout> : null}

      <Step n={1} title={t('smsCampaigns.steps.text')} hint={t('smsCampaigns.steps.textHint')} done={!!template}>
        {approved.length === 0 ? (
          <InfoCallout tone="info">{t('smsCampaigns.steps.noApproved')}</InfoCallout>
        ) : (
          <div className="space-y-2" role="radiogroup">
            {approved.map((x) => {
              const on = template?.id === x.id;
              return (
                <button
                  key={x.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setPicked(x.id)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl border p-3 text-left text-sm transition-colors',
                    on ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-border hover:border-primary/40',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-5 shrink-0 items-center justify-center rounded-full border',
                      on ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
                    )}
                  >
                    {on ? <Check className="size-3" /> : null}
                  </span>
                  {/* SMS pufakchasi — «Matnlar» tabidagi bilan bir xil ko'rinish. */}
                  <span
                    className={cn(
                      'min-w-0 flex-1 rounded-2xl rounded-tl-md px-3.5 py-2.5 leading-relaxed',
                      on ? 'bg-background' : 'bg-muted/60',
                    )}
                  >
                    <SmsText full={x.full ?? x.text} text={x.text} />
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {t('smsCampaigns.steps.parts', { count: x.parts })}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {pending.length ? (
          <ul className="space-y-2">
            {pending.map((x) => (
              <li
                key={x.id}
                className="flex items-center gap-3 rounded-xl border border-dashed p-3 text-sm text-muted-foreground"
              >
                <Clock className="size-4 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 rounded-2xl rounded-tl-md bg-muted/40 px-3.5 py-2.5 leading-relaxed">
                  <SmsText full={x.full ?? x.text} text={x.text} />
                </span>
                <span
                  className="shrink-0 text-xs font-medium text-amber-700 dark:text-amber-400"
                  title={t('smsCampaigns.newForm.pendingHint')}
                >
                  {t('smsCampaigns.templates.state.moderation')}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {template?.promotion ? (
          <InfoCallout tone="info">
            {t('smsCampaigns.steps.promoLinked', {
              code: template.promotion.code,
              name: template.promotion.name,
              days: template.promotion.days,
            })}
          </InfoCallout>
        ) : null}
        {/* Shu sahifada oyna: ilgari «Matnlar» ga o'tib, tanlangan guruh va vaqt yo'qolardi. */}
        <button
          type="button"
          onClick={() => setTextDialog(true)}
          className="inline-block text-sm font-medium text-primary hover:underline"
        >
          {t('smsCampaigns.steps.writeNew')}
        </button>
        {textDialog ? <TemplateDialog onClose={() => setTextDialog(false)} /> : null}
      </Step>

      <Step n={2} title={t('smsCampaigns.audienceLabel')} hint={t('smsCampaigns.recipientsHint')} done={recipients > 0}>
        <ChoiceCards
          columns={3}
          value={audience.kind}
          onChange={(k) =>
            // Chiqarilganlar guruh almashganda ham saqlanadi: bu aniq odamlar.
            setAudience(
              k === 'inactive'
                ? { kind: k, days: audience.days ?? PROMO_INACTIVE_DAYS_DEFAULT, exclude: audience.exclude }
                : { kind: k, exclude: audience.exclude },
            )
          }
          options={PROMO_AUDIENCE_KINDS.map((k) => {
            // Son nom yonida kichik belgi — rahbar har kartani bosib qidirmasin.
            // Bo'sh guruh ham oddiy turadi (o'chiq kulrang karta «buzilgan» ko'rinardi).
            const n = counts.data?.[k];
            return {
              value: k,
              icon: AUDIENCE_ICONS[k],
              label: (
                <>
                  {t(`smsCampaigns.audience.${k}`)}
                  {n !== undefined ? (
                    <span className="ml-1.5 inline-block rounded-full bg-muted px-2 align-[1px] text-xs font-medium tabular-nums text-muted-foreground">
                      {formatNumber(n)}
                    </span>
                  ) : null}
                </>
              ),
              hint: t(`smsCampaigns.audienceHint.${k}`),
            };
          })}
        />
        {audience.kind === 'inactive' ? (
          <InactiveDays
            days={audience.days ?? PROMO_INACTIVE_DAYS_DEFAULT}
            onChange={(days) => setAudience({ kind: 'inactive', days, exclude: audience.exclude })}
          />
        ) : null}
        {/* Son — oddiy jumla, ro'yxat — alohida havola (ilgari yashil «chip» edi,
            bosiladimi-yo'qmi bilinmasdi). */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="inline-flex items-center gap-2 font-medium">
            <Users className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            {recipients > 0
              ? t('smsCampaigns.steps.recipients', { count: recipients })
              : t('smsCampaigns.send.noRecipients')}
          </span>
          {capped > 0 ? (
            <span className="text-muted-foreground">
              {t('smsCampaigns.newForm.capped', { count: formatNumber(capped) })}
            </span>
          ) : null}
          {excluded > 0 ? (
            <span className="text-muted-foreground">
              {t('smsCampaigns.people.excluded', { count: formatNumber(excluded) })}
            </span>
          ) : null}
          {recipients > 0 || excluded > 0 ? (
            <button
              type="button"
              onClick={() => setPeopleOpen(true)}
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              {t('smsCampaigns.people.open')}
            </button>
          ) : null}
        </div>
        <AudiencePeopleSheet
          audience={audience}
          recipients={recipients}
          open={peopleOpen}
          onOpenChange={setPeopleOpen}
          onExcludeChange={(exclude) => setAudience({ ...audience, exclude: exclude.length ? exclude : undefined })}
        />
      </Step>

      <Step n={3} title={t('smsCampaigns.steps.when')} hint={t('smsCampaigns.newForm.whenHint')} done>
        <ChoiceCards
          columns={2}
          value={when}
          onChange={(v) => setWhen(v)}
          options={[
            { value: 'now', icon: Send, label: t('smsCampaigns.send.now') },
            { value: 'later', icon: CalendarClock, label: t('smsCampaigns.send.later') },
          ]}
        />
        {when === 'later' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="promo-date">{t('smsCampaigns.send.date')}</Label>
              <Input id="promo-date" type="date" value={date} min={tashkentDateKey(new Date())} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('smsCampaigns.send.time')}</Label>
              <Select value={time} onValueChange={setTime}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROMO_SMS_SEND_HOURS.map((h) => (
                    <SelectItem key={h} value={h}>
                      {h}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        ) : null}
        {pastTime ? <p className="text-sm text-destructive">{t('smsCampaigns.send.pastTime')}</p> : null}
        {/* Xulosa bitta gapda; rejalashtirilganda — pul va ro'yxat yuborish
            paytida hisoblanadi (`prepare`), bu yerdagi son taxmin. */}
        {!pastTime ? (
          <p className="text-sm">
            <span className="font-medium">{whenLine}</span>
            {scheduled ? <span className="text-muted-foreground"> {t('smsCampaigns.newForm.laterNote')}</span> : null}
          </p>
        ) : null}
        {/* «Qoidalar» tabidagi ro'yxatning o'zi — formada boshqa matn yo'q. */}
        <PromoSmsLimitsPopover />
      </Step>

      {!rulesOk ? (
        <InfoCallout tone="warning">
          {t('smsCampaigns.legal.notAccepted')}{' '}
          <Link to="/promo-sms?tab=rules" className="font-medium text-primary hover:underline">
            {t('smsCampaigns.legal.open')}
          </Link>
        </InfoCallout>
      ) : null}

      {/* «Xizmat tayyor emas» — faqat pastki panelda (ilgari karta ham, panel ham
          bir gapni takrorlardi). Xato emas — kutish (egasi 2026-12-06). */}

      {/* Pastga yopishgan: uzun ro'yxatda «Yuborish» va narx doim ko'rinsin.
          Joylashuv `UnsavedChangesBar` bilan bir: telefonda pastki menyu ustida,
          to'liq kenglikda, AI tugmasi panel ustiga ko'tariladi (`useLiftAiButton`). */}
      <div ref={barRef} className="sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 lg:bottom-9">
        <Card className="border-primary/20 shadow-lg">
          <CardContent className="flex flex-wrap items-center gap-3 p-3.5 sm:gap-4 sm:p-5">
            <span className="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:flex">
              <Wallet className="size-5" />
            </span>
            <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
              <p className="text-base font-semibold tabular-nums">
                {t('smsCampaigns.steps.total', { count: recipients, sum: formatMoney(estimate) })}
              </p>
              {/* Sabab yoki isbot — panelda bitta qator. Balans yetmasligi
                  BIRINCHI: uni rahbar o'zi tuzatadi. Avval Cleanet xizmati
                  cheklovi uni yopib qo'yardi — rahbar «birozdan keyin»ni o'qib
                  kutardi, balans esa baribir yetmasdi (owner 2026-12-06). */}
              {!enough ? (
                <p className="text-sm text-destructive">
                  {keep > 0
                    ? t('smsCampaigns.steps.notEnoughKeep', { balance: formatMoney(balance), keep: formatMoney(keep) })
                    : t('smsCampaigns.steps.notEnough', { balance: formatMoney(balance) })}
                </p>
              ) : limited ? (
                <p className="text-sm text-muted-foreground" title={t('smsCampaigns.serviceLimit.body')}>
                  {t('smsCampaigns.serviceLimit.title')}
                </p>
              ) : (
                <p className="hidden text-sm text-muted-foreground sm:block">
                  {[
                    perPerson > 0 ? t('smsCampaigns.newForm.perPerson', { price: formatMoney(Math.round(perPerson)) }) : null,
                    keep > 0
                      ? t('smsCampaigns.steps.balanceLineKeep', { balance: formatMoney(balance), spendable: formatMoney(spendable) })
                      : t('smsCampaigns.steps.balanceLine', { balance: formatMoney(balance) }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
            <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
              {/* To'ldirish shu yerda ochiladi — forma tashlab ketilmaydi (2026-12-06). */}
              {!enough ? <SmsBalanceActions history={false} /> : null}
              {/* Rejalashtirish — bekor qilsa bo'ladi, darhol; «Hozir» — pul va SMS
                  qaytmaydi, avval qisqa tasdiq (2026-12-06). */}
              <Button
                size="lg"
                className="w-full sm:w-auto"
                disabled={!ready || create.isPending}
                onClick={scheduled ? submit : () => setConfirmOpen(true)}
              >
                {scheduled ? <CalendarClock className="size-4" /> : <Send className="size-4" />}
                {t(scheduled ? 'smsCampaigns.newForm.schedule' : 'smsCampaigns.newForm.sendNow')}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('smsCampaigns.newForm.confirmTitle')}
        description={t('smsCampaigns.newForm.confirmText')}
        confirmLabel={t('smsCampaigns.newForm.confirmSend')}
        confirmVariant="default"
        isLoading={create.isPending}
        onConfirm={() => {
          setConfirmOpen(false);
          submit();
        }}
      >
        {template ? (
          <div className="space-y-3 text-sm">
            <p className="rounded-2xl rounded-tl-md bg-muted/60 px-3.5 py-2.5 leading-relaxed">
              <SmsText full={template.full ?? template.text} text={template.text} />
            </p>
            <dl className="space-y-1.5">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{t('smsCampaigns.newForm.confirmWho')}</dt>
                <dd className="text-right font-medium">
                  {t(`smsCampaigns.audience.${audience.kind}`)} ·{' '}
                  {t('smsCampaigns.newForm.count', { count: formatNumber(recipients) })}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{t('smsCampaigns.newForm.confirmCost')}</dt>
                <dd className="text-right font-medium">≈ {formatMoney(estimate)}</dd>
              </div>
            </dl>
            <p className="text-xs text-muted-foreground">{t('smsCampaigns.newForm.reserveNote')}</p>
          </div>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

/** «Cleanet: …» — korxona nomi so'nik, matnning o'zi ko'zga tashlansin. */
/**
 * Boshiga qo'yilgan korxona nomi xira. Nom matn ichida bo'lsa boshida hech
 * narsa yo'q — shuning uchun «birinchi ': '» emas, `full` ning `text` dan
 * oldingi qismi (aks holda «Buyurtma uchun:» xira bo'lardi).
 */
function SmsText({ full, text }: { full: string; text?: string | null }) {
  const body = text?.replace(/\s+/g, ' ').trim() ?? '';
  const cut = body && full !== body && full.endsWith(body) ? full.length - body.length - 2 : -1;
  if (cut <= 0 || full.slice(cut, cut + 2) !== ': ') return <>{full}</>;
  return (
    <>
      <span className="font-medium text-muted-foreground">{full.slice(0, cut)}: </span>
      {full.slice(cut + 2)}
    </>
  );
}

function Step({
  n,
  title,
  hint,
  done,
  children,
}: {
  n: number;
  title: string;
  hint: string;
  done: boolean;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold',
              done ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
            )}
          >
            {done ? <Check className="size-4" /> : n}
          </span>
          <div className="min-w-0 pt-0.5">
            <h2 className="text-base font-semibold leading-tight">{title}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
          </div>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

/**
 * «Ancha vaqtdan beri kelmaganlar» muddati — bitta jumla: «Oxirgi buyurtmasiga
 * [2 oydan] ko'p bo'lgan mijozlar». Odam birligida (hafta/oy/yil); «Boshqa
 * muddat» — kun yoziladi. Rejected (2026-11-30, rahbar): «30 kun / 60 kun»
 * tugmalari + alohida qirqilgan maydon — kunlarda o'ylanmaydi, ikki boshqaruv
 * bir narsani qiladi.
 */
function InactiveDays({ days, onChange }: { days: number; onChange: (days: number) => void }) {
  const { t } = useTranslation();
  const preset = PROMO_INACTIVE_PRESETS.find((p) => p.days === days);
  const [custom, setCustom] = useState(!preset);
  // Yozilayotgan son: har bosishda qisilmasin («120» uchun «1» o'tadi).
  const [draft, setDraft] = useState(preset ? '' : String(days));
  const commit = () => {
    const n = Math.round(Number(draft));
    if (!draft || !Number.isFinite(n)) return setDraft(String(days));
    const v = Math.min(PROMO_INACTIVE_DAYS_MAX, Math.max(PROMO_INACTIVE_DAYS_MIN, n));
    setDraft(String(v));
    onChange(v);
  };
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>{t('smsCampaigns.days.lead')}</span>
        <Select
          value={custom ? 'custom' : String(days)}
          onValueChange={(v) => {
            if (v === 'custom') {
              setCustom(true);
              setDraft(String(days));
              return;
            }
            setCustom(false);
            onChange(Number(v));
          }}
        >
          <SelectTrigger className="h-9 w-auto min-w-36 font-medium">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PROMO_INACTIVE_PRESETS.map((p) => (
              <SelectItem key={p.key} value={String(p.days)}>
                {t(`smsCampaigns.days.${p.key}`)}
              </SelectItem>
            ))}
            <SelectItem value="custom">{t('smsCampaigns.days.custom')}</SelectItem>
          </SelectContent>
        </Select>
        {custom ? (
          <span className="inline-flex items-center gap-2">
            <Input
              type="number"
              inputMode="numeric"
              min={PROMO_INACTIVE_DAYS_MIN}
              max={PROMO_INACTIVE_DAYS_MAX}
              className="h-9 w-24 tabular-nums"
              aria-label={t('smsCampaigns.days.customAria')}
              value={draft}
              autoFocus
              onChange={(e) => {
                setDraft(e.target.value);
                const n = Math.round(Number(e.target.value));
                if (n >= PROMO_INACTIVE_DAYS_MIN && n <= PROMO_INACTIVE_DAYS_MAX) onChange(n);
              }}
              onBlur={commit}
            />
            <span>{t('smsCampaigns.days.customUnit')}</span>
          </span>
        ) : null}
        <span>{t('smsCampaigns.days.tail')}</span>
      </div>
      {custom ? (
        <p className="text-xs text-muted-foreground">
          {t('smsCampaigns.days.customHint', { min: PROMO_INACTIVE_DAYS_MIN, max: PROMO_INACTIVE_DAYS_MAX })}
        </p>
      ) : null}
    </div>
  );
}
