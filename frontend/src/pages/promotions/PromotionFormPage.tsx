import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Banknote,
  CalendarDays,
  CalendarClock,
  Check,
  CircleAlert,
  CircleCheck,
  HandCoins,
  Infinity as InfinityIcon,
  Lock,
  MessageCircle,
  Percent,
  Repeat2,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Tag,
  TicketPercent,
  TriangleAlert,
  UserPlus,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { DetailHeader, InfoCallout, LoadingState } from '@/components/common';
import { DateField } from '@/components/ui/date-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MoneyInput } from '@/components/ui/money-input';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { tashkentDateKey, tashkentIso } from '@/modules/announcements';
import {
  promotionRewardText,
  usePromotion,
  usePromotions,
  useSavePromotion,
  type Promotion,
  type PromotionChannel,
  type PromotionInput,
  type PromotionKind,
} from '@/modules/promotions';
import { LoadFailed } from './LoadFailed';
import { PromotionDelivery } from './PromotionDelivery';
import { PromotionPreview } from './PromotionPreview';
import { PromotionTemplatePicker } from './PromotionTemplatePicker';
import { KIND_LOOK, LIVE_STATUSES } from './promotion-look';
import {
  AMOUNT_PRESETS,
  channelKey,
  codePercentMismatch,
  codeSuggestions,
  durationEndKey,
  EMPTY_DRAFT,
  PERCENT_PRESETS,
  PROMO_CODE_RE,
  PROMOTION_TEMPLATE_IDS,
  promotionMaxSpend,
  promotionTemplates,
  seasonOf,
  type PromotionDraft,
  type PromotionDuration,
  type PromotionTemplateId,
} from './promotion-templates';

/**
 * Sana — Toshkent kalendar kuni: boshlanish 00:00, tugash o'sha kunning
 * oxirgi daqiqasi («31-maygacha» shu kun ham kiradi).
 */
const dayStart = (d: string) => (d ? tashkentIso(d, '00:00') : null);
const dayEnd = (d: string) => (d ? tashkentIso(d, '23:59') : null);
const toDay = (iso: string | null) => (iso ? tashkentDateKey(iso) : '');
/** Buyurtma qayerdan — belgisi bot va Kabinet uchun hamma joyda bir xil. */
const CHANNEL_ICON: Record<PromotionChannel, LucideIcon> = { bot: MessageCircle, app: Smartphone };
const num = (v: string) => (v.trim() === '' ? null : Number(v));
/** Faqat 1 dan boshlanadigan son: «0 ta buyurtma» server uchun xato, bo'sh — cheksiz. */
const countOnly = (v: string) => v.replace(/\D/g, '').replace(/^0+/, '');

type FormState = PromotionDraft & { name: string; startsAt: string; endsAt: string; isActive: boolean };
type StepState = 'done' | 'current' | 'todo';

function formFrom(p: Promotion): FormState {
  return {
    name: p.name,
    kind: p.kind,
    code: p.code ?? '',
    channels: p.channels ?? ['bot', 'app'],
    rewardType: p.rewardType,
    rewardValue: String(Number(p.rewardValue)),
    maxDiscount: p.maxDiscount ? String(Number(p.maxDiscount)) : '',
    minOrderAmount: p.minOrderAmount ? String(Number(p.minOrderAmount)) : '',
    newCustomersOnly: p.newCustomersOnly,
    duration: p.endsAt ? 'custom' : 'none',
    startsAt: toDay(p.startsAt),
    endsAt: toDay(p.endsAt),
    totalLimit: p.totalLimit != null ? String(p.totalLimit) : '',
    perCustomerLimit: p.perCustomerLimit != null ? String(p.perCustomerLimit) : '',
    referrerRewardAmount: p.referrerRewardAmount ? String(Number(p.referrerRewardAmount)) : '',
    referrerValidDays: p.referrerValidDays != null ? String(p.referrerValidDays) : '90',
    isActive: p.isActive,
  };
}

/**
 * «Yangi aksiya» → avval tayyor aksiya kartalari (`?template=` yo'q bo'lsa);
 * karta formani raqamlari bilan to'ldirib ochadi. Tahrirlash — darhol forma.
 * Forma aksiya YUKLANGANDAN keyin ochiladi va boshlang'ich qiymatni shu
 * paytda oladi (effektda qayta yozish har refetch'da kiritilganni o'chirardi).
 */
export function PromotionFormPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const existing = usePromotion(id);
  const list = usePromotions();
  const { t } = useTranslation();

  if (id) {
    if (existing.isLoading || list.isLoading) return <LoadingState />;
    // Yuklanmagan aksiya uchun bo'sh forma ochilsa, «Saqlash» uni ustidan yozardi.
    if (!existing.data) return <LoadFailed onRetry={() => void existing.refetch()} busy={existing.isFetching} />;
    return <PromotionForm key={existing.data.id} id={id} existing={existing.data} all={list.data ?? []} />;
  }
  if (list.isLoading) return <LoadingState />;
  const promotions = list.data ?? [];
  const templateId = params.get('template') as PromotionTemplateId | null;
  if (!templateId || !PROMOTION_TEMPLATE_IDS.includes(templateId)) {
    return (
      <div className="space-y-5 pb-10">
        <DetailHeader
          back={{ to: '/promotions', label: t('promotions.title') }}
          icon={TicketPercent}
          title={t('promotions.templates.title')}
          description={t('promotions.templates.hint')}
        />
        <PromotionTemplatePicker promotions={promotions} />
      </div>
    );
  }
  const tpl = promotionTemplates(new Date()).find((x) => x.id === templateId)!;
  const name =
    tpl.id === 'custom'
      ? ''
      : tpl.id === 'seasonal'
        ? t(`promotions.templates.season.${seasonOf(new Date())}`)
        : t(`promotions.templates.${tpl.id}.title`);
  // Band kodga «-2» qo'shilmaydi — forma «band» deydi va o'qiladigan kod taklif qiladi.
  const initial: FormState = { ...tpl.draft, name, startsAt: '', endsAt: '', isActive: true };
  return <PromotionForm key={templateId} templateId={templateId} initial={initial} all={promotions} />;
}

/**
 * Forma (rahbar 2026-12-03 chizmani ma'qulladi): 1) nomi va kodi / kanal /
 * taklif qilganga, 2) mijoz nima oladi (avval foiz yoki summa), 3) muddat va
 * cheklovlar — doim ochiq, 4) mijoz ko'rinishi. Qadam raqami to'ldirilganda
 * yashil ✓, joriysi ko'k. Pastda xulosa va «eng ko'p xarajat». Rejected:
 * nomi va limitlarni yopiq «Qo'shimcha shartlar» ichida saqlash — majburiy
 * nom ko'rinmasdi, limit unutilardi.
 */
function PromotionForm({
  id,
  existing: p,
  templateId,
  initial,
  all,
}: {
  id?: string;
  existing?: Promotion;
  templateId?: PromotionTemplateId;
  initial?: FormState;
  all: Promotion[];
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const save = useSavePromotion();
  const [form, setForm] = useState<FormState>(() =>
    p ? formFrom(p) : (initial ?? { ...EMPTY_DRAFT, name: '', startsAt: '', endsAt: '', isActive: true }),
  );
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Promotion | null>(null);
  // Server qoidasi bilan bir xil (`LOCKED_AFTER_USE`): boshqa chegirmaga
  // yutqazgan nomzod ham qulflaydi.
  const usedOn = p ? (p.stats.attached ?? p.stats.orders) : 0;
  const locked = usedOn > 0;
  const referral = form.kind === 'referral';

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setError(null);
    setForm((f) => ({ ...f, [key]: value }));
  };

  if (created) return <CreatedCard promotion={created} />;

  const endKey = form.duration === 'custom' ? form.endsAt : (durationEndKey(form.duration, new Date(), form.startsAt) ?? '');

  // Kod bandmi — o'zidan boshqa aksiyalar orasida (server ham rad etadi).
  const others = all.filter((x) => x.id !== id && x.code);
  const codeUp = form.code.trim().toUpperCase();
  const takenBy = codeUp ? others.find((x) => x.code!.toUpperCase() === codeUp) : undefined;
  const codeValid = PROMO_CODE_RE.test(form.code.trim());

  // Ikki «birinchi buyurtma» aksiyasidan yangisi qo'llanadi (`findChannelBonus`) —
  // eskisi jimgina to'xtab qolmasin, ochishdan oldin aytiladi.
  const sameChannel =
    form.kind === 'channel'
      ? all.find(
          (x) => x.id !== id && x.kind === 'channel' && LIVE_STATUSES.has(x.status) && form.channels.some((c) => x.channels?.includes(c)),
        )
      : undefined;

  const value = Number(form.rewardValue);
  const rewardOk = value > 0 && !(form.rewardType === 'percent' && value > 100);
  const identityOk =
    Boolean(form.name.trim()) &&
    (form.kind === 'code'
      ? codeValid && !takenBy
      : form.kind === 'channel'
        ? form.channels.length > 0
        : Number(form.referrerRewardAmount) > 0);
  const periodOk = form.duration !== 'custom' || Boolean(form.endsAt);
  const done = [identityOk, rewardOk, periodOk, identityOk && rewardOk && periodOk];
  const firstOpen = done.indexOf(false);
  const stepState = (i: number): StepState => (done[i] ? 'done' : i === firstOpen ? 'current' : 'todo');

  const submit = () => {
    if (!form.name.trim()) return setError(t('promotions.form.errors.name'));
    if (form.kind === 'code' && !codeValid) return setError(t('promotions.form.errors.code'));
    if (form.kind === 'code' && takenBy) return setError(t('promotions.form.errors.codeTaken', { code: codeUp }));
    if (form.kind === 'channel' && form.channels.length === 0) {
      return setError(t('promotions.form.errors.channels'));
    }
    if (!rewardOk) return setError(t('promotions.form.errors.reward'));
    const referrerAmount = Number(form.referrerRewardAmount);
    const referrerDays = Number(form.referrerValidDays);
    if (referral && (!(referrerAmount > 0) || !(referrerDays >= 1 && referrerDays <= 365))) {
      return setError(t('promotions.form.errors.referrer'));
    }
    if (form.duration === 'custom' && !form.endsAt) return setError(t('promotions.form.errors.endsAt'));
    const input: PromotionInput = {
      name: form.name.trim(),
      rewardType: form.rewardType,
      rewardValue: value,
      maxDiscount: form.rewardType === 'percent' ? num(form.maxDiscount) : null,
      minOrderAmount: num(form.minOrderAmount),
      startsAt: dayStart(form.startsAt),
      endsAt: dayEnd(endKey),
      totalLimit: num(form.totalLimit),
      perCustomerLimit: num(form.perCustomerLimit),
      newCustomersOnly: form.kind === 'code' ? form.newCustomersOnly : false,
      isActive: form.isActive,
      ...(form.kind === 'code'
        ? { code: form.code.trim() }
        : form.kind === 'channel'
          ? { channels: form.channels }
          : { referrerRewardAmount: referrerAmount, referrerValidDays: referrerDays }),
      ...(id ? {} : { kind: form.kind }),
    };
    // Qulflangan maydonlar yuborilmaydi — server ham o'zgarishni rad etadi.
    if (locked) {
      delete input.code;
      delete input.referrerRewardAmount;
      delete input.referrerValidDays;
      const { rewardType: _a, rewardValue: _b, maxDiscount: _c, minOrderAmount: _d, ...rest } = input;
      return save.mutate({ id, input: rest as PromotionInput }, { onSuccess: () => navigate(`/promotions/${id}`) });
    }
    save.mutate(
      { id, input },
      {
        // Kodli aksiya ochilgach — kodni mijozga yetkazish yo'li (aks holda
        // kodni hech kim bilmaydi). Saqlangach — aksiya sahifasiga.
        onSuccess: (saved) => (!id && saved.kind === 'code' ? setCreated(saved) : navigate(`/promotions/${saved.id}`)),
      },
    );
  };

  const reward = promotionRewardText(
    {
      rewardType: form.rewardType,
      rewardValue: String(value || 0),
      maxDiscount: form.rewardType === 'percent' && form.maxDiscount ? form.maxDiscount : null,
    },
    t,
    formatMoney,
  );

  const { icon: KindIcon } = KIND_LOOK[form.kind];
  const identityTitle =
    form.kind === 'code'
      ? t('promotions.form.stepIdentityCode')
      : form.kind === 'channel'
        ? t('promotions.form.stepIdentityChannel')
        : t('promotions.form.stepIdentityReferral');

  return (
    <div className="space-y-4 pb-10">
      <DetailHeader
        back={
          id
            ? { to: `/promotions/${id}`, label: p?.name ?? t('promotions.title') }
            : { to: '/promotions/new', label: t('promotions.templates.title') }
        }
        icon={KindIcon}
        title={p ? p.name : t('promotions.form.newTitle')}
        description={
          id ? t('promotions.form.editHint') : (
            <>
              {t('promotions.form.fromTemplate')}{' '}
              <span className="font-medium text-foreground">{t(`promotions.templates.${templateId ?? 'custom'}.title`)}</span>
              {', '}
              <Link to="/promotions/new" className="text-primary underline-offset-2 hover:underline">
                {t('promotions.form.otherTemplate')}
              </Link>
            </>
          )
        }
      />

      {locked ? (
        <InfoCallout icon={Lock}>{t('promotions.form.lockedHint', { count: usedOn })}</InfoCallout>
      ) : null}

      <Step n={1} state={stepState(0)} title={identityTitle}>
        {!id && templateId === 'custom' ? (
          <Field icon={KindIcon} label={t('promotions.form.trigger')}>
            <Chips
              value={form.kind}
              onChange={(v: PromotionKind) => set('kind', v)}
              options={(['code', 'channel', 'referral'] as PromotionKind[]).map((k) => ({
                value: k,
                label: t(`promotions.kind.${k}`),
                icon: KIND_LOOK[k].icon,
              }))}
            />
          </Field>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field icon={Tag} label={t('promotions.form.nameLabel')}>
            <Input
              value={form.name}
              maxLength={120}
              placeholder={t('promotions.form.namePh')}
              onChange={(e) => set('name', e.target.value)}
            />
          </Field>
          {form.kind === 'code' ? (
            <Field icon={TicketPercent} locked={locked} label={t('promotions.form.codeLabel')}>
              <Input
                value={form.code}
                disabled={locked}
                maxLength={32}
                className="uppercase tracking-wide"
                onChange={(e) => set('code', e.target.value.toUpperCase().replace(/\s/g, ''))}
              />
              {!locked ? (
                <CodeStatus
                  code={codeUp}
                  valid={codeValid}
                  takenBy={takenBy}
                  mismatch={codePercentMismatch(codeUp, form.rewardType, form.rewardValue)}
                  percent={value}
                  suggestions={
                    takenBy
                      ? codeSuggestions(codeUp, others.map((x) => x.code!), new Date(), form.rewardType === 'percent' ? value : null)
                      : []
                  }
                  onPick={(c) => set('code', c)}
                />
              ) : null}
            </Field>
          ) : null}
        </div>
        {form.kind === 'code' ? null : form.kind === 'channel' ? (
          <Field icon={Smartphone} label={t('promotions.form.stepChannel')} hint={t('promotions.form.channelHint')}>
            <div className="flex flex-wrap gap-2">
              {(['bot', 'app'] as PromotionChannel[]).map((ch) => {
                const on = form.channels.includes(ch);
                const Icon = CHANNEL_ICON[ch];
                return (
                  <ChipButton
                    key={ch}
                    on={on}
                    onClick={() => set('channels', on ? form.channels.filter((c) => c !== ch) : [...form.channels, ch])}
                  >
                    <Icon className="size-4" aria-hidden />
                    {t(`promotions.channel.${ch}`)}
                    {on ? <Check className="size-4" aria-hidden /> : null}
                  </ChipButton>
                );
              })}
            </div>
            {sameChannel ? (
              <p className="flex items-start gap-1.5 pt-0.5 text-xs text-amber-700 dark:text-amber-400">
                <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
                {t('promotions.form.channelBusy', { name: sameChannel.name })}
              </p>
            ) : null}
          </Field>
        ) : (
          <Field icon={HandCoins} locked={locked} label={t('promotions.form.stepReferrer')} hint={t('promotions.form.referrerHint')}>
            <AmountChips value={form.referrerRewardAmount} disabled={locked} onChange={(v) => set('referrerRewardAmount', v)} />
            <div className="flex flex-wrap items-center gap-2 pt-1 text-sm">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <CalendarClock className="size-4 shrink-0" aria-hidden />
                {t('promotions.form.referrerDays')}
              </span>
              <Chips
                value={form.referrerValidDays}
                disabled={locked}
                onChange={(v) => set('referrerValidDays', v)}
                options={['30', '60', '90', '180'].map((d) => ({ value: d, label: t('promotions.form.daysCount', { days: d }) }))}
              />
            </div>
          </Field>
        )}
      </Step>

      <Step
        n={2}
        state={stepState(1)}
        title={referral ? t('promotions.form.stepFriend') : t('promotions.form.stepReward')}
        hint={t('promotions.summary.noStacking')}
      >
        <RewardPicker form={form} set={set} disabled={locked} />
      </Step>

      <Step n={3} state={stepState(2)} title={t('promotions.form.stepLimits')}>
        <Field icon={CalendarClock} label={t('promotions.form.stepPeriod')}>
          <Chips
            value={form.duration}
            onChange={(v: PromotionDuration) => set('duration', v)}
            options={(['week', 'twoWeeks', 'month', 'threeMonths', 'none', 'custom'] as PromotionDuration[]).map((d) => ({
              value: d,
              label: t(`promotions.form.duration.${d}`),
              icon: d === 'none' ? InfinityIcon : d === 'custom' ? CalendarDays : undefined,
            }))}
          />
        </Field>
        {form.duration === 'custom' || form.startsAt ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('promotions.form.startsAt')}>
              <DateField value={form.startsAt} onChange={(next) => set('startsAt', next)} />
            </Field>
            {form.duration === 'custom' ? (
              <Field label={t('promotions.form.endsAt')}>
                <DateField value={form.endsAt} onChange={(next) => set('endsAt', next)} />
              </Field>
            ) : null}
          </div>
        ) : null}
        {form.duration !== 'custom' ? <PeriodLine endKey={endKey} /> : null}
        <div className="grid gap-3 border-t border-border pt-3.5 sm:grid-cols-3">
          <Field icon={ShoppingBag} label={t('promotions.form.totalLimit')}>
            <Input
              inputMode="numeric"
              value={form.totalLimit}
              placeholder={t('promotions.form.unlimited')}
              onChange={(e) => set('totalLimit', countOnly(e.target.value))}
            />
          </Field>
          {form.kind === 'code' ? (
            <Field icon={Repeat2} label={t('promotions.form.perCustomerLimit')}>
              <Input
                inputMode="numeric"
                value={form.perCustomerLimit}
                placeholder={t('promotions.form.unlimited')}
                onChange={(e) => set('perCustomerLimit', countOnly(e.target.value))}
              />
            </Field>
          ) : null}
          <Field icon={Wallet} locked={locked} label={t('promotions.form.minOrder')}>
            <MoneyInput
              disabled={locked}
              value={form.minOrderAmount}
              placeholder={t('promotions.form.noMin')}
              onChange={(v) => set('minOrderAmount', v)}
            />
          </Field>
        </div>
        {/* Kimga — cheklov: ilgari nom ostida turardi (2026-12-24 ko'chirildi). */}
        {form.kind === 'code' ? (
          <label
            className={cn(
              'flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-3 transition-colors hover:bg-muted/40',
              form.newCustomersOnly ? 'border-emerald-500 dark:border-emerald-500/60' : 'border-border',
            )}
          >
            <UserPlus className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 flex-1 text-sm">
              <span className="block font-medium">{t('promotions.form.newCustomersOnly')}</span>
              <span className="block text-muted-foreground">{t('promotions.form.newCustomersHint')}</span>
            </span>
            <Checkbox checked={form.newCustomersOnly} onCheckedChange={(on) => set('newCustomersOnly', on === true)} />
          </label>
        ) : null}
      </Step>

      <Step n={4} state={stepState(3)} title={t('promotions.form.stepPreview')} hint={t('promotions.form.stepPreviewHint')}>
        {rewardOk && (form.kind !== 'code' || codeUp) ? (
          <PromotionPreview
            kind={form.kind}
            code={form.code}
            channels={form.channels}
            reward={reward}
            friendAmount={form.rewardType === 'amount' ? formatMoney(value || 0) : reward}
            referrerAmount={Number(form.referrerRewardAmount) || 0}
          />
        ) : (
          <p className="text-sm text-muted-foreground">{t(`promotions.preview.${form.kind === 'code' ? 'emptyCode' : 'empty'}`)}</p>
        )}
      </Step>

      {/* «Faol» kaliti yo'q — to'xtatish aksiya sahifasida bitta tugma (rahbar
          2026-12-03: bitta ish uchun ikki joy chalkashtiradi). */}
      {/* Pastga yopishgan: uzun formada xulosa va «Saqlash» doim ko'rinsin.
          Joylashuv «SMS tarqatma» formasidagi bilan bir (AI tugmasiga joy). */}
      <div className="sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 mr-16 lg:bottom-9 lg:mr-[4.5rem] xl:mr-0">
        <Card className={cn('shadow-lg', done[3] ? 'border-emerald-300 dark:border-emerald-700' : 'border-primary/20')}>
          <CardContent className="flex flex-wrap items-center gap-3 p-3.5 sm:flex-nowrap sm:gap-4 sm:p-4">
            <div className="min-w-0 flex-1 space-y-1.5 text-sm leading-relaxed">
              {error ? (
                <p className="font-medium text-destructive">{error}</p>
              ) : (
                <>
                  {/* Telefonda 2 qator — panel formani yopib qo'ymasin. */}
                  <p className="line-clamp-2 sm:line-clamp-none">
                    <Summary form={form} endKey={endKey} reward={reward} />
                  </p>
                  <SpendChip form={form} />
                </>
              )}
            </div>
            <div className="flex w-full gap-2 sm:w-auto">
              <Button
                variant="outline"
                className="px-3 sm:px-4"
                onClick={() => navigate(id ? `/promotions/${id}` : '/promotions')}
              >
                {t('common.actions.cancel')}
              </Button>
              <Button className="min-w-0 flex-1 px-3 sm:flex-none sm:px-4" onClick={submit} disabled={save.isPending}>
                {id ? t('common.actions.save') : t('promotions.form.create')}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** Kod holati yozilayotganda: bo'sh (yashil) yoki band (sabab + taklif). */
function CodeStatus({
  code,
  valid,
  takenBy,
  mismatch,
  percent,
  suggestions,
  onPick,
}: {
  code: string;
  valid: boolean;
  takenBy: Promotion | undefined;
  /** Koddagi son chegirma foiziga mos kelmasa — o'sha son. */
  mismatch: number | null;
  percent: number;
  suggestions: string[];
  onPick: (code: string) => void;
}) {
  const { t } = useTranslation();
  if (takenBy) {
    return (
      <div className="space-y-1.5 pt-0.5 text-xs">
        <p className="flex items-start gap-1.5 text-amber-700 dark:text-amber-400">
          <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
          {t('promotions.form.codeTaken', { code, name: takenBy.name })}
        </p>
        {suggestions.length ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-muted-foreground">{t('promotions.form.codeTry')}</span>
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onPick(s)}
                className="rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 font-medium tracking-wide text-violet-800 hover:bg-violet-100 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300"
              >
                {s}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    );
  }
  if (code && valid && mismatch != null) {
    return (
      <p className="flex items-start gap-1.5 pt-0.5 text-xs text-amber-700 dark:text-amber-400">
        <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
        {t('promotions.form.codeMismatch', { code: mismatch, percent })}
      </p>
    );
  }
  if (code && valid) {
    return (
      <p className="flex items-center gap-1.5 pt-0.5 text-xs text-emerald-700 dark:text-emerald-400">
        <CircleCheck className="size-3.5" aria-hidden />
        {t('promotions.form.codeFree')}
      </p>
    );
  }
  return <p className="pt-0.5 text-xs text-muted-foreground">{t('promotions.form.codeHint')}</p>;
}

/**
 * Avval tur — foiz yoki summa, keyin faqat o'sha turdagi tez tugmalar.
 * Rejected: summa va foizni bitta qatorda aralash 8 tugma (rahbar 2026-12-03).
 */
function RewardPicker({
  form,
  set,
  disabled,
}: {
  form: FormState;
  set: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const percent = form.rewardType === 'percent';
  const presets = percent ? PERCENT_PRESETS : AMOUNT_PRESETS;
  const isPreset = presets.includes(Number(form.rewardValue));
  const [custom, setCustom] = useState(!isPreset && Boolean(form.rewardValue));
  const switchType = (type: 'percent' | 'amount') => {
    if (type === form.rewardType) return;
    setCustom(false);
    set('rewardType', type);
    set('rewardValue', '');
    if (type === 'amount') set('maxDiscount', '');
  };
  return (
    <>
      <div className="inline-flex rounded-lg border border-border p-0.5" role="group">
        {(['percent', 'amount'] as const).map((type) => (
          <button
            key={type}
            type="button"
            disabled={disabled}
            aria-pressed={form.rewardType === type}
            onClick={() => switchType(type)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60',
              form.rewardType === type ? 'bg-primary/10 font-semibold text-primary' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {type === 'percent' ? <Percent className="size-4" aria-hidden /> : <Banknote className="size-4" aria-hidden />}
            {t(`promotions.form.${type}`)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {presets.map((v) => (
          <ChipButton
            key={v}
            on={!custom && Number(form.rewardValue) === v}
            disabled={disabled}
            onClick={() => {
              setCustom(false);
              set('rewardValue', String(v));
            }}
          >
            {percent ? `${v}%` : formatMoney(v)}
          </ChipButton>
        ))}
        <ChipButton on={custom} dashed disabled={disabled} onClick={() => setCustom(true)}>
          {t('promotions.form.other')}
        </ChipButton>
      </div>
      {custom ? (
        percent ? (
          <div className="relative w-28">
            <Input
              inputMode="decimal"
              disabled={disabled}
              value={form.rewardValue}
              aria-label={t('promotions.form.percent')}
              onChange={(e) => set('rewardValue', e.target.value.replace(/[^\d.]/g, ''))}
              className="pr-7"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
          </div>
        ) : (
          <MoneyInput
            className="max-w-xs"
            disabled={disabled}
            value={form.rewardValue}
            aria-label={t('promotions.form.amount')}
            onChange={(v) => set('rewardValue', v)}
          />
        )
      ) : null}
      {/* Foizda chegara — katta gilamda chegirma kutilmaganda oshib ketmasin. */}
      {percent ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            {disabled ? <Lock className="size-4 shrink-0" aria-hidden /> : <ShieldCheck className="size-4 shrink-0" aria-hidden />}
            {t('promotions.form.capPerOrder')}
          </span>
          <MoneyInput
            className="w-48 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
            disabled={disabled}
            value={form.maxDiscount}
            placeholder={t('promotions.form.noCap')}
            onChange={(v) => set('maxDiscount', v)}
          />
        </div>
      ) : null}
    </>
  );
}

function AmountChips({ value, disabled, onChange }: { value: string; disabled?: boolean; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  const isPreset = AMOUNT_PRESETS.includes(Number(value));
  const [custom, setCustom] = useState(!isPreset && Boolean(value));
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {AMOUNT_PRESETS.map((v) => (
          <ChipButton
            key={v}
            on={!custom && Number(value) === v}
            disabled={disabled}
            onClick={() => {
              setCustom(false);
              onChange(String(v));
            }}
          >
            {formatMoney(v)}
          </ChipButton>
        ))}
        <ChipButton on={custom} dashed disabled={disabled} onClick={() => setCustom(true)}>
          {t('promotions.form.other')}
        </ChipButton>
      </div>
      {custom ? <MoneyInput className="max-w-xs" disabled={disabled} value={value} onChange={onChange} /> : null}
    </>
  );
}

/** Tugma bilan tanlangan muddat — aniq oxirgi kun so'z bilan. */
function PeriodLine({ endKey }: { endKey: string }) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  return (
    <p className="text-sm text-muted-foreground">
      {endKey ? t('promotions.form.untilLine', { date: formatDateAbsolute(dayEnd(endKey)!) }) : t('promotions.form.noEndLine')}
    </p>
  );
}

/** «Eng ko'p xarajat» — ochishdan oldin; chegarasiz bo'lsa ham aytiladi. */
function SpendChip({ form }: { form: FormState }) {
  const { t } = useTranslation();
  if (!(Number(form.rewardValue) > 0)) return null;
  const spend = promotionMaxSpend(form);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
        spend == null
          ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
          : 'bg-muted text-foreground',
      )}
    >
      {spend == null ? <TriangleAlert className="size-3.5 shrink-0" aria-hidden /> : <Banknote className="size-3.5 shrink-0" aria-hidden />}
      {spend != null ? t('promotions.form.maxSpend', { amount: formatMoney(spend) }) : t('promotions.form.maxSpendNone')}
    </span>
  );
}

/**
 * Kodli aksiya ochildi (rahbar 2026-12-03): yashil ✓, mijoz nima olishi va
 * darhol «Mijozlar kodni qayerdan biladi?» — xuddi shu karta aksiya
 * sahifasida ham turadi, keyin qaytib davom ettiriladi.
 */
function CreatedCard({ promotion }: { promotion: Promotion }) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const reward = promotionRewardText(promotion, t, formatMoney);
  const until = promotion.endsAt
    ? t('promotions.row.until', { date: formatDateAbsolute(promotion.endsAt) })
    : t('promotions.row.noEnd');
  return (
    <div className="space-y-4 pb-10 pt-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-4 p-5 sm:flex-nowrap">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            <Check className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">{t('promotions.created.title', { code: promotion.code ?? '' })}</h2>
            <p className="text-sm text-muted-foreground">
              {reward}, {until}. {t('promotions.created.question')}
            </p>
          </div>
          <Button asChild variant="outline" className="shrink-0">
            <Link to={`/promotions/${promotion.id}`}>
              {t('promotions.created.page')}
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </CardContent>
      </Card>
      <PromotionDelivery promotion={promotion} />
    </div>
  );
}

/** Butun aksiya bitta jumlada — pastki panelda doim ko'rinadi. */
function Summary({ form, endKey, reward }: { form: FormState; endKey: string; reward: string }) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  if (!(Number(form.rewardValue) > 0)) return <span className="text-muted-foreground">{t('promotions.summary.empty')}</span>;
  const sentences = [
    form.kind === 'code'
      ? t('promotions.summary.code', { code: form.code || '…', reward })
      : form.kind === 'referral'
        ? t('promotions.summary.referral', {
            reward,
            amount: formatMoney(Number(form.referrerRewardAmount) || 0),
            days: Number(form.referrerValidDays) || 0,
          })
        : t(`promotions.summary.${channelKey('channel', form.channels)}`, { reward }),
  ];
  if (form.minOrderAmount) sentences.push(t('promotions.summary.min', { amount: formatMoney(Number(form.minOrderAmount)) }));
  if (form.newCustomersOnly && form.kind === 'code') sentences.push(t('promotions.summary.newOnly'));
  const limits: string[] = [];
  if (endKey) limits.push(t('promotions.summary.until', { date: formatDateAbsolute(dayEnd(endKey)!) }));
  if (form.totalLimit) limits.push(t('promotions.summary.total', { count: Number(form.totalLimit) }));
  // Bonus va tavsiya o'zi birinchi buyurtmaga — «har mijozga 1 marta» ortiqcha.
  if (limits.length) sentences.push(t('promotions.summary.limits', { list: limits.join(', ') }));
  if (form.kind === 'code' && form.perCustomerLimit && !form.newCustomersOnly) {
    sentences.push(t('promotions.summary.perCustomer', { count: Number(form.perCustomerLimit) }));
  }
  return <span>{sentences.join(' ')}</span>;
}

const STEP_BADGE: Record<StepState, string> = {
  done: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  current: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  todo: 'bg-muted text-muted-foreground',
};

function Step({
  n,
  state,
  title,
  hint,
  children,
}: {
  n: number;
  state: StepState;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-3.5 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold', STEP_BADGE[state])}>
            {state === 'done' ? <Check className="size-4" aria-hidden /> : n}
          </span>
          <div className="min-w-0 pt-0.5">
            <h2 className="text-base font-semibold leading-tight">{title}</h2>
            {hint ? <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p> : null}
          </div>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

function Field({
  icon: Icon,
  label,
  hint,
  locked,
  children,
}: {
  icon?: LucideIcon;
  label: string;
  hint?: string;
  /** Ishlatilgan aksiyada o'zgarmaydi — qulf belgisi va kulrang maydon. */
  locked?: boolean;
  children: ReactNode;
}) {
  const Mark = locked ? Lock : Icon;
  return (
    <div
      className={cn(
        'space-y-1.5',
        locked && '[&_input:disabled]:cursor-not-allowed [&_input:disabled]:bg-muted [&_input:disabled]:text-muted-foreground',
      )}
    >
      <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {Mark ? <Mark className="size-3.5 shrink-0" aria-hidden /> : null}
        {label}
      </Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function ChipButton({
  on,
  dashed,
  disabled,
  onClick,
  children,
}: {
  on: boolean;
  dashed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-sm tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        on
          ? 'border-emerald-500 bg-emerald-50 font-semibold text-emerald-800 dark:border-emerald-500/60 dark:bg-emerald-500/10 dark:text-emerald-300'
          : cn('border-border hover:border-primary/40 hover:bg-muted/40', dashed && 'border-dashed text-muted-foreground'),
      )}
    >
      {children}
    </button>
  );
}

function Chips<V extends string>({
  value,
  onChange,
  options,
  disabled,
}: {
  value: V;
  onChange: (v: V) => void;
  options: Array<{ value: V; label: string; icon?: LucideIcon }>;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <ChipButton key={o.value} on={o.value === value} disabled={disabled} onClick={() => onChange(o.value)}>
          {o.icon ? <o.icon className="size-4" aria-hidden /> : null}
          {o.label}
        </ChipButton>
      ))}
    </div>
  );
}
