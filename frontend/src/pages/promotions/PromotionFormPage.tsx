import { useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Lock, MessageCircle, TicketPercent, UsersRound } from 'lucide-react';
import { InfoCallout, LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
  useSavePromotion,
  type Promotion,
  type PromotionChannel,
  type PromotionInput,
  type PromotionKind,
  type PromotionRewardType,
} from '@/modules/promotions';
import { channelKey } from './PromotionsPage';

/**
 * Sana — Toshkent kalendar kuni: boshlanish 00:00, tugash o'sha kunning
 * oxirgi daqiqasi («31-maygacha» shu kun ham kiradi). Brauzer mintaqasiga
 * qaramaydi (`tashkentIso`).
 */
const dayStart = (d: string) => (d ? tashkentIso(d, '00:00') : null);
const dayEnd = (d: string) => (d ? tashkentIso(d, '23:59') : null);
const toDay = (iso: string | null) => (iso ? tashkentDateKey(iso) : '');

type FormState = {
  name: string;
  kind: PromotionKind;
  code: string;
  channels: PromotionChannel[];
  rewardType: PromotionRewardType;
  rewardValue: string;
  maxDiscount: string;
  minOrderAmount: string;
  newCustomersOnly: boolean;
  startsAt: string;
  endsAt: string;
  totalLimit: string;
  perCustomerLimit: string;
  referrerRewardAmount: string;
  referrerValidDays: string;
  isActive: boolean;
};

const EMPTY: FormState = {
  name: '',
  kind: 'code',
  code: '',
  channels: ['bot', 'app'],
  rewardType: 'percent',
  rewardValue: '',
  maxDiscount: '',
  minOrderAmount: '',
  newCustomersOnly: false,
  startsAt: '',
  endsAt: '',
  totalLimit: '',
  perCustomerLimit: '1',
  referrerRewardAmount: '',
  referrerValidDays: '90',
  isActive: true,
};

const num = (v: string) => (v.trim() === '' ? null : Number(v));

/**
 * Yangi aksiya / tahrirlash. Maydonlar to'liq enda (yon tomonda ko'rinish
 * yo'q); pastdagi blok butun aksiyani BITTA jumla bilan takrorlaydi — rahbar
 * saqlashdan oldin o'qib tekshiradi. Ishlatilgan aksiyada kod va chegirma
 * qulf (server ham rad etadi): ochiq buyurtmalar qoidani tirik o'qiydi.
 */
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
 * Forma aksiya YUKLANGANDAN keyin ochiladi va boshlang'ich qiymatni shu
 * paytda oladi (effektda qayta yozish emas — u har refetch'da kiritilganni
 * o'chirib yuborardi).
 */
export function PromotionFormPage() {
  const { id } = useParams();
  const existing = usePromotion(id);
  if (id && existing.isLoading) return <LoadingState />;
  return <PromotionForm key={existing.data?.id ?? 'new'} id={id} existing={existing.data} />;
}

function PromotionForm({ id, existing: p }: { id?: string; existing?: Promotion }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const save = useSavePromotion();
  const [form, setForm] = useState<FormState>(() => (p ? formFrom(p) : EMPTY));
  const [error, setError] = useState<string | null>(null);
  const locked = Boolean(p && p.stats.orders > 0);


  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setError(null);
    setForm((f) => ({ ...f, [key]: value }));
  };

  const submit = () => {
    if (!form.name.trim()) return setError(t('promotions.form.errors.name'));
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
    const referral = form.kind === 'referral';
    const referrerAmount = Number(form.referrerRewardAmount);
    const referrerDays = Number(form.referrerValidDays);
    if (referral && (!(referrerAmount > 0) || !(referrerDays >= 1 && referrerDays <= 365))) {
      return setError(t('promotions.form.errors.referrer'));
    }
    const input: PromotionInput = {
      name: form.name.trim(),
      rewardType: form.rewardType,
      rewardValue: value,
      maxDiscount: form.rewardType === 'percent' ? num(form.maxDiscount) : null,
      minOrderAmount: num(form.minOrderAmount),
      startsAt: dayStart(form.startsAt),
      endsAt: dayEnd(form.endsAt),
      totalLimit: num(form.totalLimit),
      perCustomerLimit: num(form.perCustomerLimit),
      newCustomersOnly: form.newCustomersOnly,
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
      return save.mutate(
        { id, input: rest as PromotionInput },
        { onSuccess: () => navigate('/promotions') },
      );
    }
    save.mutate({ id, input }, { onSuccess: () => navigate('/promotions') });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        icon={TicketPercent}
        title={p ? p.name : t('promotions.form.newTitle')}
        description={t('promotions.form.description')}
      />

      {locked ? (
        <InfoCallout icon={Lock}>
          {t('promotions.form.lockedHint', { count: p!.stats.orders })}
        </InfoCallout>
      ) : null}

      <Card className="divide-y divide-border p-0">
        <Section label={t('promotions.form.name')}>
          <Input
            value={form.name}
            maxLength={120}
            placeholder={t('promotions.form.namePlaceholder')}
            onChange={(e) => set('name', e.target.value)}
          />
        </Section>

        <Section label={t('promotions.form.trigger')}>
          <Choice
            disabled={Boolean(id)}
            value={form.kind}
            onChange={(v) => set('kind', v)}
            options={[
              { value: 'code', label: t('promotions.kind.code'), icon: TicketPercent },
              { value: 'channel', label: t('promotions.kind.channel'), icon: MessageCircle },
              { value: 'referral', label: t('promotions.kind.referral'), icon: UsersRound },
            ]}
          />
          {form.kind === 'referral' ? (
            <p className="mt-3 text-xs text-muted-foreground">{t('promotions.form.referralHint')}</p>
          ) : form.kind === 'code' ? (
            <div className="mt-3 space-y-1.5">
              <Label>{t('promotions.form.code')}</Label>
              <Input
                value={form.code}
                disabled={locked}
                maxLength={32}
                className="font-mono uppercase"
                placeholder="BAHOR20"
                onChange={(e) => set('code', e.target.value.toUpperCase())}
              />
              <p className="text-xs text-muted-foreground">{t('promotions.form.codeHint')}</p>
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {(['bot', 'app'] as const).map((ch) => (
                <label key={ch} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={form.channels.includes(ch)}
                    onCheckedChange={(on) =>
                      set(
                        'channels',
                        on ? [...form.channels, ch] : form.channels.filter((c) => c !== ch),
                      )
                    }
                  />
                  {t(`promotions.channel.${ch}`)}
                </label>
              ))}
              <p className="text-xs text-muted-foreground">{t('promotions.form.channelHint')}</p>
            </div>
          )}
        </Section>

        <Section
          label={form.kind === 'referral' ? t('promotions.form.friendReward') : t('promotions.form.reward')}
        >
          <div className="flex flex-wrap items-center gap-3">
            <Choice
              disabled={locked}
              value={form.rewardType}
              onChange={(v) => set('rewardType', v)}
              options={[
                { value: 'percent', label: t('promotions.form.percent') },
                { value: 'amount', label: t('promotions.form.amount') },
              ]}
            />
            {form.rewardType === 'percent' ? (
              <>
                <div className="relative w-28">
                  <Input
                    inputMode="decimal"
                    disabled={locked}
                    value={form.rewardValue}
                    onChange={(e) => set('rewardValue', e.target.value.replace(/[^\d.]/g, ''))}
                    className="pr-7"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                    %
                  </span>
                </div>
                <span className="text-sm text-muted-foreground">{t('promotions.form.capLabel')}</span>
                <MoneyInput
                  className="min-w-40 flex-1"
                  disabled={locked}
                  value={form.maxDiscount}
                  placeholder={t('promotions.form.noCap')}
                  onChange={(v) => set('maxDiscount', v)}
                />
              </>
            ) : (
              <MoneyInput
                className="min-w-40 flex-1"
                disabled={locked}
                value={form.rewardValue}
                onChange={(v) => set('rewardValue', v)}
              />
            )}
          </div>
        </Section>

        {form.kind === 'referral' ? (
          <Section label={t('promotions.form.referrerReward')}>
            <div className="flex flex-wrap items-center gap-3">
              <MoneyInput
                className="min-w-40 flex-1"
                value={form.referrerRewardAmount}
                onChange={(v) => set('referrerRewardAmount', v)}
              />
              <span className="text-sm text-muted-foreground">{t('promotions.form.referrerDays')}</span>
              <Input
                inputMode="numeric"
                className="w-24"
                value={form.referrerValidDays}
                onChange={(e) => set('referrerValidDays', e.target.value.replace(/\D/g, ''))}
              />
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">{t('promotions.form.referrerHint')}</p>
          </Section>
        ) : null}

        <Section label={t('promotions.form.conditions')}>
          <div className="flex items-center gap-3">
            <span className="whitespace-nowrap text-sm text-muted-foreground">
              {t('promotions.form.minOrder')}
            </span>
            <MoneyInput
              className="flex-1"
              disabled={locked}
              value={form.minOrderAmount}
              placeholder={t('promotions.form.noMin')}
              onChange={(v) => set('minOrderAmount', v)}
            />
          </div>
          {/* Do'st tavsiyasi o'zi faqat birinchi buyurtmaga — belgi kerak emas. */}
          {form.kind === 'referral' ? null : (
            <label className="mt-3 flex items-center gap-2 text-sm">
              <Checkbox
                checked={form.newCustomersOnly}
                onCheckedChange={(on) => set('newCustomersOnly', on === true)}
              />
              {t('promotions.form.newCustomersOnly')}
            </label>
          )}
        </Section>

        <Section label={t('promotions.form.periodAndLimits')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('promotions.form.startsAt')}>
              <Input type="date" value={form.startsAt} onChange={(e) => set('startsAt', e.target.value)} />
            </Field>
            <Field label={t('promotions.form.endsAt')}>
              <Input type="date" value={form.endsAt} onChange={(e) => set('endsAt', e.target.value)} />
            </Field>
            <Field label={t('promotions.form.totalLimit')}>
              <Input
                inputMode="numeric"
                value={form.totalLimit}
                placeholder={t('promotions.form.unlimited')}
                onChange={(e) => set('totalLimit', e.target.value.replace(/\D/g, ''))}
              />
            </Field>
            {form.kind === 'referral' ? null : (
              <Field label={t('promotions.form.perCustomerLimit')}>
                <Input
                  inputMode="numeric"
                  value={form.perCustomerLimit}
                  placeholder={t('promotions.form.unlimited')}
                  onChange={(e) => set('perCustomerLimit', e.target.value.replace(/\D/g, ''))}
                />
              </Field>
            )}
          </div>
        </Section>

        {id ? (
          <Section label={t('promotions.form.state')}>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>{form.isActive ? t('promotions.form.activeOn') : t('promotions.form.activeOff')}</span>
              <Switch checked={form.isActive} onCheckedChange={(on) => set('isActive', on)} />
            </label>
          </Section>
        ) : null}

        <div className="bg-muted/40 px-4 py-3.5 text-sm leading-relaxed">
          <Summary form={form} />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3">
          {error ? <p className="mr-auto text-sm text-destructive">{error}</p> : null}
          <Button variant="outline" onClick={() => navigate('/promotions')}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={submit} disabled={save.isPending}>
            {t('common.actions.save')}
          </Button>
        </div>
      </Card>
    </div>
  );
}

/** Butun aksiya bitta jumlada — saqlashdan oldin o'qib tekshirish uchun. */
function Summary({ form }: { form: FormState }) {
  const { t } = useTranslation();
  // Aniq sana: «Ertaga gacha» emas, «31-may gacha».
  const { formatDateAbsolute } = useFormatDate();
  const value = Number(form.rewardValue);
  if (!(value > 0)) return <span className="text-muted-foreground">{t('promotions.summary.empty')}</span>;
  const reward = promotionRewardText(
    {
      rewardType: form.rewardType,
      rewardValue: String(value),
      maxDiscount: form.rewardType === 'percent' && form.maxDiscount ? form.maxDiscount : null,
    },
    t,
    formatMoney,
  );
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
  if (form.minOrderAmount) {
    sentences.push(t('promotions.summary.min', { amount: formatMoney(Number(form.minOrderAmount)) }));
  }
  // Do'st tavsiyasida belgi yashirin va server uni o'chiradi — jumlada ham yo'q.
  if (form.newCustomersOnly && form.kind !== 'referral') sentences.push(t('promotions.summary.newOnly'));
  const limits: string[] = [];
  if (form.endsAt) limits.push(t('promotions.summary.until', { date: formatDateAbsolute(dayEnd(form.endsAt)!) }));
  if (form.totalLimit) limits.push(t('promotions.summary.total', { count: Number(form.totalLimit) }));
  if (form.kind !== 'referral') {
    limits.push(
      form.perCustomerLimit
        ? t('promotions.summary.perCustomer', { count: Number(form.perCustomerLimit) })
        : t('promotions.summary.perCustomerUnlimited'),
    );
  }
  if (limits.length) sentences.push(t('promotions.summary.limits', { list: limits.join(', ') }));
  sentences.push(t('promotions.summary.noStacking'));
  return <span>{sentences.join(' ')}</span>;
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="px-4 py-3.5">
      <p className="mb-2 text-sm text-muted-foreground">{label}</p>
      {children}
    </div>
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

function Choice<V extends string>({
  value,
  onChange,
  options,
  disabled,
}: {
  value: V;
  onChange: (v: V) => void;
  options: Array<{ value: V; label: string; icon?: typeof TicketPercent; disabled?: boolean }>;
  disabled?: boolean;
}) {
  return (
    <div className="inline-flex overflow-hidden rounded-md border">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={disabled || o.disabled}
          onClick={() => onChange(o.value)}
          className={cn(
            'flex items-center gap-1.5 px-3.5 py-1.5 text-sm transition-colors disabled:cursor-not-allowed',
            o.value === value
              ? 'bg-muted font-medium text-foreground'
              : 'text-muted-foreground hover:bg-muted/50',
            (disabled || o.disabled) && o.value !== value && 'opacity-50',
          )}
        >
          {o.icon ? <o.icon className="size-4" /> : null}
          {o.label}
        </button>
      ))}
    </div>
  );
}
