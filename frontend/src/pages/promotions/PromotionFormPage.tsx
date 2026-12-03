import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, ChevronDown, CircleCheck, Lock, Megaphone, MessageSquareText, TicketPercent } from 'lucide-react';
import { DetailHeader, InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MoneyInput } from '@/components/ui/money-input';
import { Switch } from '@/components/ui/switch';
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
} from '@/modules/promotions';
import { PromotionPreview } from './PromotionPreview';
import { PromotionTemplatePicker } from './PromotionTemplatePicker';
import {
  AMOUNT_PRESETS,
  channelKey,
  durationEndKey,
  EMPTY_DRAFT,
  freeCode,
  PERCENT_PRESETS,
  PROMOTION_TEMPLATE_IDS,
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
const num = (v: string) => (v.trim() === '' ? null : Number(v));

type FormState = PromotionDraft & { name: string; startsAt: string; endsAt: string; isActive: boolean };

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
    if (existing.isLoading) return <LoadingState />;
    return <PromotionForm key={existing.data?.id ?? 'missing'} id={id} existing={existing.data} />;
  }
  if (list.isLoading) return <LoadingState />;
  const promotions = list.data ?? [];
  const templateId = params.get('template') as PromotionTemplateId | null;
  if (!templateId || !PROMOTION_TEMPLATE_IDS.includes(templateId)) {
    return (
      <div className="mx-auto max-w-4xl space-y-5 pb-10">
        <DetailHeader
          back={{ to: '/promotions', label: t('promotions.title') }}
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
  const initial: FormState = {
    ...tpl.draft,
    code: freeCode(tpl.draft.code, promotions.map((p) => p.code ?? '')),
    name,
    startsAt: '',
    endsAt: '',
    isActive: true,
  };
  return <PromotionForm key={templateId} templateId={templateId} initial={initial} />;
}

function PromotionForm({
  id,
  existing: p,
  templateId,
  initial,
}: {
  id?: string;
  existing?: Promotion;
  templateId?: PromotionTemplateId;
  initial?: FormState;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const save = useSavePromotion();
  const [form, setForm] = useState<FormState>(() =>
    p ? formFrom(p) : (initial ?? { ...EMPTY_DRAFT, name: '', startsAt: '', endsAt: '', isActive: true }),
  );
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Promotion | null>(null);
  // Qo'shimcha shartlar — to'ldirilgan bo'lsa ochiq turadi (yashirin cheklov qolmasin).
  const [moreOpen, setMoreOpen] = useState(
    () => Boolean(p && (p.minOrderAmount || p.totalLimit || p.startsAt)) || templateId === 'custom',
  );
  const locked = Boolean(p && p.stats.orders > 0);
  const referral = form.kind === 'referral';

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setError(null);
    setForm((f) => ({ ...f, [key]: value }));
  };

  if (created) return <CreatedCard promotion={created} templateId={templateId} />;

  const endKey = form.duration === 'custom' ? form.endsAt : durationEndKey(form.duration, new Date()) ?? '';

  const submit = () => {
    if (!form.name.trim()) {
      setMoreOpen(true); // nom shu bo'limda — xato ko'rinmas joyda qolmasin
      return setError(t('promotions.form.errors.name'));
    }
    if (form.kind === 'code' && !/^[A-Za-z0-9_-]{3,32}$/.test(form.code.trim())) {
      return setError(t('promotions.form.errors.code'));
    }
    if (form.kind === 'channel' && form.channels.length === 0) {
      return setError(t('promotions.form.errors.channels'));
    }
    const value = Number(form.rewardValue);
    if (!(value > 0) || (form.rewardType === 'percent' && value > 100)) {
      return setError(t('promotions.form.errors.reward'));
    }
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
      const { rewardType: _a, rewardValue: _b, maxDiscount: _c, minOrderAmount: _d, ...rest } = input;
      return save.mutate({ id, input: rest as PromotionInput }, { onSuccess: () => navigate(`/promotions/${id}`) });
    }
    save.mutate(
      { id, input },
      {
        // Kodli aksiya ochilgach — kodni mijozga yetkazish yo'li (aks holda
        // kodni hech kim bilmaydi). Bonus va tavsiya o'zi ko'rinadi.
        // Saqlangach — aksiya sahifasiga (natija va holat o'sha yerda).
        onSuccess: (saved) => (!id && saved.kind === 'code' ? setCreated(saved) : navigate(`/promotions/${saved.id}`)),
      },
    );
  };

  const reward = promotionRewardText(
    {
      rewardType: form.rewardType,
      rewardValue: String(Number(form.rewardValue) || 0),
      maxDiscount: form.rewardType === 'percent' && form.maxDiscount ? form.maxDiscount : null,
    },
    t,
    formatMoney,
  );

  // «O'zim sozlayman» da birinchi qadam — aksiya turi.
  const first = !id && templateId === 'custom' ? 1 : 0;
  return (
    <div className="mx-auto max-w-4xl space-y-4 pb-10">
      <DetailHeader
        back={{
          to: id ? `/promotions/${id}` : '/promotions/new',
          label: id ? (p?.name ?? t('promotions.title')) : t('promotions.templates.title'),
        }}
        icon={TicketPercent}
        title={p ? p.name : templateId && templateId !== 'custom' ? t(`promotions.templates.${templateId}.title`) : t('promotions.form.newTitle')}
      />

      {locked ? (
        <InfoCallout icon={Lock}>{t('promotions.form.lockedHint', { count: p!.stats.orders })}</InfoCallout>
      ) : null}

      {!id && templateId === 'custom' ? (
        <Step n={1} title={t('promotions.form.trigger')}>
          <Chips
            value={form.kind}
            onChange={(v) => set('kind', v)}
            options={[
              { value: 'code', label: t('promotions.kind.code') },
              { value: 'channel', label: t('promotions.kind.channel') },
              { value: 'referral', label: t('promotions.kind.referral') },
            ]}
          />
        </Step>
      ) : null}

      <Step
        n={first + 1}
        title={referral ? t('promotions.form.stepFriend') : t('promotions.form.stepReward')}
        hint={t('promotions.summary.noStacking')}
      >
        <RewardPicker form={form} set={set} disabled={locked} />
      </Step>

      {form.kind === 'code' ? (
        <Step n={first + 2} title={t('promotions.form.stepCode')} hint={t('promotions.form.codeHint')}>
          <Input
            value={form.code}
            disabled={locked}
            maxLength={32}
            className="max-w-xs font-mono uppercase"
            aria-label={t('promotions.form.code')}
            onChange={(e) => set('code', e.target.value.toUpperCase())}
          />
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={form.newCustomersOnly} onCheckedChange={(on) => set('newCustomersOnly', on === true)} />
            {t('promotions.form.newCustomersOnly')}
          </label>
        </Step>
      ) : form.kind === 'channel' ? (
        <Step n={first + 2} title={t('promotions.form.stepChannel')} hint={t('promotions.form.channelHint')}>
          <div className="flex flex-wrap gap-2">
            {(['bot', 'app'] as PromotionChannel[]).map((ch) => {
              const on = form.channels.includes(ch);
              return (
                <ChipButton
                  key={ch}
                  on={on}
                  onClick={() => set('channels', on ? form.channels.filter((c) => c !== ch) : [...form.channels, ch])}
                >
                  {on ? <Check className="size-4" /> : null}
                  {t(`promotions.channel.${ch}`)}
                </ChipButton>
              );
            })}
          </div>
        </Step>
      ) : (
        <Step n={first + 2} title={t('promotions.form.stepReferrer')} hint={t('promotions.form.referrerHint')}>
          <AmountChips
            value={form.referrerRewardAmount}
            onChange={(v) => set('referrerRewardAmount', v)}
          />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">{t('promotions.form.referrerDays')}</span>
            <Chips
              value={form.referrerValidDays}
              onChange={(v) => set('referrerValidDays', v)}
              options={['30', '60', '90', '180'].map((d) => ({ value: d, label: t('promotions.form.daysCount', { days: d }) }))}
            />
          </div>
        </Step>
      )}

      <Step n={first + 3} title={t('promotions.form.stepPeriod')}>
        <Chips
          value={form.duration}
          onChange={(v: PromotionDuration) => set('duration', v)}
          options={(['week', 'twoWeeks', 'month', 'threeMonths', 'none', 'custom'] as PromotionDuration[]).map((d) => ({
            value: d,
            label: t(`promotions.form.duration.${d}`),
          }))}
        />
        {form.duration === 'custom' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('promotions.form.startsAt')}>
              <Input type="date" value={form.startsAt} onChange={(e) => set('startsAt', e.target.value)} />
            </Field>
            <Field label={t('promotions.form.endsAt')}>
              <Input type="date" value={form.endsAt} onChange={(e) => set('endsAt', e.target.value)} />
            </Field>
          </div>
        ) : (
          <PeriodLine endKey={endKey} />
        )}

        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          className="flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          aria-expanded={moreOpen}
        >
          <ChevronDown className={cn('size-4 transition-transform', moreOpen && 'rotate-180')} />
          {t('promotions.form.more')}
        </button>
        {moreOpen ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('promotions.form.minOrder')}>
              <MoneyInput
                disabled={locked}
                value={form.minOrderAmount}
                placeholder={t('promotions.form.noMin')}
                onChange={(v) => set('minOrderAmount', v)}
              />
            </Field>
            <Field label={t('promotions.form.totalLimit')}>
              <Input
                inputMode="numeric"
                value={form.totalLimit}
                placeholder={t('promotions.form.unlimited')}
                onChange={(e) => set('totalLimit', e.target.value.replace(/\D/g, ''))}
              />
            </Field>
            {referral ? null : (
              <Field label={t('promotions.form.perCustomerLimit')}>
                <Input
                  inputMode="numeric"
                  value={form.perCustomerLimit}
                  placeholder={t('promotions.form.unlimited')}
                  onChange={(e) => set('perCustomerLimit', e.target.value.replace(/\D/g, ''))}
                />
              </Field>
            )}
            {form.duration === 'custom' ? null : (
              <Field label={t('promotions.form.startsAt')}>
                <Input type="date" value={form.startsAt} onChange={(e) => set('startsAt', e.target.value)} />
              </Field>
            )}
            <Field label={t('promotions.form.name')}>
              <Input value={form.name} maxLength={120} onChange={(e) => set('name', e.target.value)} />
            </Field>
          </div>
        ) : null}
      </Step>

      <Step n={first + 4} title={t('promotions.form.stepPreview')} hint={t('promotions.form.stepPreviewHint')}>
        <PromotionPreview
          kind={form.kind}
          code={form.code}
          channels={form.channels}
          reward={reward}
          friendAmount={form.rewardType === 'amount' ? formatMoney(Number(form.rewardValue) || 0) : reward}
          referrerAmount={Number(form.referrerRewardAmount) || 0}
        />
      </Step>

      {id ? (
        <Card>
          <CardContent className="p-4 sm:p-5">
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>{form.isActive ? t('promotions.form.activeOn') : t('promotions.form.activeOff')}</span>
              <Switch checked={form.isActive} onCheckedChange={(on) => set('isActive', on)} />
            </label>
          </CardContent>
        </Card>
      ) : null}

      {/* Pastga yopishgan: uzun formada xulosa va «Saqlash» doim ko'rinsin.
          Joylashuv «SMS tarqatma» formasidagi bilan bir (AI tugmasiga joy). */}
      <div className="sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 mr-16 lg:bottom-9 lg:mr-[4.5rem] xl:mr-0">
        <Card className="border-primary/20 shadow-lg">
          <CardContent className="flex flex-wrap items-center gap-3 p-3.5 sm:flex-nowrap sm:gap-4 sm:p-4">
            {/* Telefonda 2 qator — panel formani yopib qo'ymasin. */}
            <div className="line-clamp-2 min-w-0 flex-1 text-sm leading-relaxed sm:line-clamp-none">
              {error ? <p className="font-medium text-destructive">{error}</p> : <Summary form={form} endKey={endKey} reward={reward} />}
            </div>
            <div className="flex w-full gap-2 sm:w-auto">
              <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => navigate(id ? `/promotions/${id}` : '/promotions')}>
                {t('common.actions.cancel')}
              </Button>
              <Button className="flex-1 sm:flex-none" onClick={submit} disabled={save.isPending}>
                {id ? t('common.actions.save') : t('promotions.form.create')}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** Tez tanlash: summa yoki foiz; «Boshqa» — qo'lda (foiz/summa + chegarasi). */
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
  const current = `${form.rewardType}:${Number(form.rewardValue) || ''}`;
  const presets = [
    ...AMOUNT_PRESETS.map((v) => ({ value: `amount:${v}`, label: formatMoney(v) })),
    ...PERCENT_PRESETS.map((v) => ({ value: `percent:${v}`, label: `${v}%` })),
  ];
  const isPreset = presets.some((o) => o.value === current);
  const [custom, setCustom] = useState(!isPreset && Boolean(form.rewardValue));
  const pick = (value: string) => {
    const [type, v] = value.split(':') as ['amount' | 'percent', string];
    setCustom(false);
    set('rewardType', type);
    set('rewardValue', v);
    if (type === 'amount') set('maxDiscount', '');
  };
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {presets.map((o) => (
          <ChipButton key={o.value} on={!custom && current === o.value} disabled={disabled} onClick={() => pick(o.value)}>
            {o.label}
          </ChipButton>
        ))}
        <ChipButton on={custom} disabled={disabled} onClick={() => setCustom(true)}>
          {t('promotions.form.other')}
        </ChipButton>
      </div>
      {custom ? (
        <div className="flex flex-wrap items-center gap-3">
          <Chips
            disabled={disabled}
            value={form.rewardType}
            onChange={(v) => set('rewardType', v)}
            options={[
              { value: 'percent', label: t('promotions.form.percent') },
              { value: 'amount', label: t('promotions.form.amount') },
            ]}
          />
          {form.rewardType === 'percent' ? (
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
              className="min-w-40 flex-1"
              disabled={disabled}
              value={form.rewardValue}
              aria-label={t('promotions.form.amount')}
              onChange={(v) => set('rewardValue', v)}
            />
          )}
        </div>
      ) : null}
      {/* Foizda chegara — katta gilamda chegirma kutilmaganda oshib ketmasin. */}
      {form.rewardType === 'percent' ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted-foreground">{t('promotions.form.capLabel')}</span>
          <MoneyInput
            className="w-48"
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

function AmountChips({ value, onChange }: { value: string; onChange: (v: string) => void }) {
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
            onClick={() => {
              setCustom(false);
              onChange(String(v));
            }}
          >
            {formatMoney(v)}
          </ChipButton>
        ))}
        <ChipButton on={custom} onClick={() => setCustom(true)}>
          {t('promotions.form.other')}
        </ChipButton>
      </div>
      {custom ? <MoneyInput className="max-w-xs" value={value} onChange={onChange} /> : null}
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

/** Kodli aksiya ochildi — kodni mijozga qayerdan yetkazish. */
function CreatedCard({ promotion, templateId }: { promotion: Promotion; templateId?: PromotionTemplateId }) {
  const { t } = useTranslation();
  const smsFirst = templateId === 'comeback';
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-10 pt-6">
      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <CircleCheck className="mt-0.5 size-6 shrink-0 text-primary" />
            <div>
              <h2 className="text-lg font-semibold">
                {t('promotions.created.title', { code: promotion.code ?? '' })}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{t('promotions.created.question')}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant={smsFirst ? 'default' : 'outline'}>
              <Link to="/promo-sms?tab=texts">
                <MessageSquareText className="size-4" />
                {t('promotions.created.sms')}
              </Link>
            </Button>
            <Button asChild variant={smsFirst ? 'outline' : 'default'}>
              <Link to="/announcements/new">
                <Megaphone className="size-4" />
                {t('promotions.created.announcement')}
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/promotions">{t('promotions.created.back')}</Link>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t('promotions.created.staffHint')}</p>
        </CardContent>
      </Card>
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
  if (form.kind === 'code' && form.perCustomerLimit) {
    limits.push(t('promotions.summary.perCustomer', { count: Number(form.perCustomerLimit) }));
  }
  if (limits.length) sentences.push(t('promotions.summary.limits', { list: limits.join(', ') }));
  return <span>{sentences.join(' ')}</span>;
}

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-3.5 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
            {n}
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

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function ChipButton({
  on,
  disabled,
  onClick,
  children,
}: {
  on: boolean;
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
        on ? 'border-primary bg-primary/10 font-medium text-primary' : 'border-border hover:border-primary/40 hover:bg-muted/40',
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
  options: Array<{ value: V; label: string }>;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <ChipButton key={o.value} on={o.value === value} disabled={disabled} onClick={() => onChange(o.value)}>
          {o.label}
        </ChipButton>
      ))}
    </div>
  );
}
