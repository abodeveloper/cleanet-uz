import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarClock, Check, Clock, Crown, Send, ShoppingBag, UserMinus, UserPlus, Users } from 'lucide-react';
import { ChoiceCards, DetailHeader, InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { tashkentDateKey, tashkentIso } from '@/modules/announcements';
import {
  isPromoSmsQuietHour,
  PROMO_SMS_SEND_HOURS,
  PROMO_AUDIENCE_KINDS,
  PROMO_INACTIVE_DAYS,
  PROMO_INACTIVE_DAYS_DEFAULT,
  PROMO_INACTIVE_DAYS_MAX,
  PROMO_INACTIVE_DAYS_MIN,
  useCreatePromoCampaign,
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
 * «Yuborish» bilan tarqatma darhol rejaga tushadi (qoralama yo'q).
 */
export function PromoSmsNewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const overview = usePromoSmsOverview();
  const templates = usePromoSmsTemplates();
  const create = useCreatePromoCampaign();
  const approved = (templates.data ?? []).filter((x) => x.moderation === 'approved' && !x.stale);
  const [picked, setPicked] = useState<string | null>(params.get('template'));
  const template = approved.find((x) => x.id === picked) ?? (approved.length === 1 ? approved[0] : undefined);
  const [audience, setAudience] = useState<PromoAudience>({ kind: 'all' });
  // «Hozir» yarim daqiqada bir yangilanadi — forma ochiq turganda tanlangan soat o'tib ketishi mumkin.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  // Yozilayotgan kun soni: har bosishda qismasin («120» yozish uchun «1» o'tadi).
  const [daysDraft, setDaysDraft] = useState('');
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [date, setDate] = useState(() => tashkentDateKey(new Date()));
  const [time, setTime] = useState('10:00');
  const preview = usePromoAudiencePreview(audience, template?.parts ?? 1);
  const recipients = preview.data?.recipients ?? 0;
  const estimate = preview.data?.estimate ?? 0;
  const balance = overview.data?.balance ?? 0;
  const enough = balance >= estimate;
  const smsOff = overview.data?.available === false;
  // Bugungi o'tib ketgan soat: server uni jim «hozir»ga aylantirardi — rahbar
  // kechroq vaqt tanlaganini o'ylab qoladi.
  const pastTime = when === 'later' && new Date(tashkentIso(date, time)).getTime() <= now;
  const ready = !!template && recipients > 0 && enough && !smsOff && !pastTime;

  if (templates.isLoading || overview.isLoading) return <LoadingState />;

  const submit = () =>
    create.mutate(
      { templateId: template!.id, audience, sendAt: when === 'now' ? null : tashkentIso(date, time) },
      { onSuccess: (c) => navigate(`/promo-sms/${c.id}`, { replace: true }) },
    );

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-10">
      <DetailHeader back={{ to: '/promo-sms', label: t('smsCampaigns.back') }} title={t('smsCampaigns.newTitle')} />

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
                    'flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors',
                    on ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-border hover:bg-muted/50',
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
                  <span className="min-w-0 flex-1">{x.full}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{t('smsCampaigns.steps.parts', { count: x.parts })}</span>
                </button>
              );
            })}
          </div>
        )}
        <Link to="/promo-sms?tab=texts" className="inline-block text-sm font-medium text-primary hover:underline">
          {t('smsCampaigns.steps.writeNew')}
        </Link>
      </Step>

      <Step n={2} title={t('smsCampaigns.audienceLabel')} hint={t('smsCampaigns.recipientsHint')} done={recipients > 0}>
        <ChoiceCards
          columns={3}
          value={audience.kind}
          onChange={(k) =>
            setAudience(k === 'inactive' ? { kind: k, days: audience.days ?? PROMO_INACTIVE_DAYS_DEFAULT } : { kind: k })
          }
          options={PROMO_AUDIENCE_KINDS.map((k) => ({
            value: k,
            icon: AUDIENCE_ICONS[k],
            label: t(`smsCampaigns.audience.${k}`),
            hint: t(`smsCampaigns.audienceHint.${k}`),
          }))}
        />
        {audience.kind === 'inactive' ? (
          <div className="space-y-1.5">
            <Label>{t('smsCampaigns.daysLabel')}</Label>
            <div className="flex flex-wrap gap-2">
              {PROMO_INACTIVE_DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={audience.days === d}
                  onClick={() => {
                    setDaysDraft('');
                    setAudience({ kind: 'inactive', days: d });
                  }}
                  className={cn(
                    'rounded-full px-3 py-1.5 text-sm ring-1 transition-colors',
                    audience.days === d ? 'bg-primary text-primary-foreground ring-primary' : 'bg-card ring-border hover:bg-muted',
                  )}
                >
                  {d} {t('smsCampaigns.daysSuffix')}
                </button>
              ))}
            </div>
            <Input
              type="number"
              inputMode="numeric"
              min={PROMO_INACTIVE_DAYS_MIN}
              max={PROMO_INACTIVE_DAYS_MAX}
              className="max-w-56"
              aria-label={t('smsCampaigns.daysCustom')}
              placeholder={t('smsCampaigns.daysCustom')}
              value={daysDraft}
              onChange={(e) => {
                setDaysDraft(e.target.value);
                const n = Math.round(Number(e.target.value));
                if (n >= PROMO_INACTIVE_DAYS_MIN && n <= PROMO_INACTIVE_DAYS_MAX) setAudience({ kind: 'inactive', days: n });
              }}
              onBlur={() => {
                const n = Math.round(Number(daysDraft));
                if (!daysDraft || !Number.isFinite(n)) return setDaysDraft('');
                const days = Math.min(PROMO_INACTIVE_DAYS_MAX, Math.max(PROMO_INACTIVE_DAYS_MIN, n));
                setDaysDraft(String(days));
                setAudience({ kind: 'inactive', days });
              }}
            />
          </div>
        ) : null}
        <p className="text-sm">
          {recipients > 0
            ? t('smsCampaigns.steps.recipients', { count: recipients })
            : t('smsCampaigns.send.noRecipients')}
        </p>
      </Step>

      <Step n={3} title={t('smsCampaigns.steps.when')} hint={t('smsCampaigns.send.rules')} done>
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
        {/* 18:00–09:00 da «Hozir» — server ertalab 09:00 ga suradi; rahbar bilsin. */}
        {when === 'now' && isPromoSmsQuietHour(new Date(now)) ? (
          <p className="text-sm text-muted-foreground">{t('smsCampaigns.send.nowQuiet')}</p>
        ) : null}
      </Step>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold">
              {t('smsCampaigns.steps.total', { count: recipients, sum: formatMoney(estimate) })}
            </p>
            <p className={cn('text-sm', enough ? 'text-muted-foreground' : 'text-destructive')}>
              {enough
                ? t('smsCampaigns.steps.balanceLine', { balance: formatMoney(balance) })
                : t('smsCampaigns.steps.notEnough', { balance: formatMoney(balance) })}
            </p>
          </div>
          {!enough ? (
            <Button variant="outline" asChild>
              <Link to="/settings?tab=sms">{t('smsCampaigns.topup')}</Link>
            </Button>
          ) : null}
          <Button size="lg" disabled={!ready || create.isPending} onClick={submit}>
            <Send className="size-4" />
            {t('smsCampaigns.steps.submit')}
          </Button>
        </CardContent>
      </Card>
    </div>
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
              'flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold',
              done ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
            )}
          >
            {n}
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold">{title}</h2>
            <p className="text-sm text-muted-foreground">{hint}</p>
          </div>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}
