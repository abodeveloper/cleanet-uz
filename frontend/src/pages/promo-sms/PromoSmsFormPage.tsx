import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CalendarClock,
  Clock,
  Crown,
  MessageSquareText,
  Send,
  ShoppingBag,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ChoiceCards,
  DetailHeader,
  DetailSection,
  InfoCallout,
  LoadingState,
  UnsavedChangesBar,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { BOT_SEND_HOURS, tashkentDateKey, tashkentIso } from '@/modules/announcements';
import {
  PROMO_INACTIVE_DAYS,
  PROMO_INACTIVE_DAYS_DEFAULT,
  promoSmsLocked,
  promoSmsStatusKey,
  useCancelPromoSms,
  useCreatePromoSms,
  usePromoAudiencePreview,
  usePromoSms,
  usePromoSmsOverview,
  useRemovePromoSms,
  useSchedulePromoSms,
  useSubmitPromoSms,
  useUpdatePromoSms,
  type PromoAudience,
  type PromoAudienceKind,
  type PromoSmsSend,
  type PromoSmsView,
} from '@/modules/promo-sms';

const PROMO_TEXT_MAX = 400;

const AUDIENCE_ICONS: Record<PromoAudienceKind, typeof Users> = {
  all: Users,
  customers: ShoppingBag,
  prospects: UserPlus,
  inactive: Clock,
  regular: Crown,
  lapsed: UserMinus,
};

/**
 * Bitta SMS xabarnoma: matn → kimga → Eskiz moderatsiyasi → yuborish va
 * natija. Yangi (`/promo-sms/new`) avval qoralama bo'lib saqlanadi.
 */
export function PromoSmsFormPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const { data, isLoading, isError } = usePromoSms(isNew ? undefined : id);
  if (!isNew && isLoading) return <LoadingState />;
  if (!isNew && (isError || !data)) return <NotFoundPage />;
  return <CampaignForm key={data?.id ?? 'new'} view={isNew ? undefined : data} />;
}

function CampaignForm({ view }: { view: PromoSmsView | undefined }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const overview = usePromoSmsOverview();
  const create = useCreatePromoSms();
  const update = useUpdatePromoSms(view?.id ?? '');
  const remove = useRemovePromoSms();
  const [text, setText] = useState(view?.text ?? '');
  const [audience, setAudience] = useState<PromoAudience>(view?.audience ?? { kind: 'all' });

  const locked = view ? promoSmsLocked(view.send.status) : false;
  const textDirty = text.trim() !== (view?.text ?? '').trim();
  const audienceDirty =
    !!view && (audience.kind !== view.audience.kind || (audience.kind === 'inactive' && audience.days !== view.audience.days));
  const dirty = !!view && (textDirty || audienceDirty);
  const parts = view?.parts || 1;
  const preview = usePromoAudiencePreview(audience, parts, !view || audienceDirty);
  const recipients = !view || audienceDirty ? (preview.data?.recipients ?? 0) : view.recipients;
  const estimate = !view || audienceDirty ? (preview.data?.estimate ?? 0) : view.estimate;
  const balance = view?.balance ?? overview.data?.balance ?? 0;
  const available = view ? view.available : overview.data?.available !== false;
  const statusKey = view ? promoSmsStatusKey({ status: view.send.status, moderation: view.moderation }) : 'draft';
  const deletable =
    !!view && (view.send.status === 'draft' || (view.send.status === 'cancelled' && view.send.reserved === 0));

  const saveNew = () =>
    create.mutate(
      { text, audience },
      { onSuccess: (c) => navigate(`/promo-sms/${c.id}`, { replace: true }) },
    );
  const saveEdits = () =>
    update.mutate({ ...(textDirty ? { text } : {}), ...(audienceDirty ? { audience } : {}) });
  const reset = () => {
    setText(view?.text ?? '');
    setAudience(view?.audience ?? { kind: 'all' });
  };
  const onRemove = () => {
    if (!view || !window.confirm(t('smsCampaigns.removeConfirm'))) return;
    remove.mutate(view.id, { onSuccess: () => navigate('/promo-sms') });
  };

  const options = (['all', 'customers', 'prospects', 'inactive', 'regular', 'lapsed'] as const).map((k) => ({
    value: k,
    icon: AUDIENCE_ICONS[k],
    label: t(`smsCampaigns.audience.${k}`),
    hint: t(`smsCampaigns.audienceHint.${k}`),
  }));

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-28">
      <DetailHeader
        back={{ to: '/promo-sms', label: t('smsCampaigns.back') }}
        title={view ? t('smsCampaigns.editTitle') : t('smsCampaigns.newTitle')}
        icon={MessageSquareText}
        badges={view ? <Badge variant="muted">{t(`smsCampaigns.status.${statusKey}`)}</Badge> : undefined}
        actions={
          deletable ? (
            <Button variant="outline" size="sm" onClick={onRemove} disabled={remove.isPending}>
              <Trash2 className="size-4" />
              {t('smsCampaigns.remove')}
            </Button>
          ) : undefined
        }
      />

      {!available ? <InfoCallout tone="warning">{t('smsCampaigns.off')}</InfoCallout> : null}
      {locked ? <InfoCallout tone="info">{t('smsCampaigns.locked')}</InfoCallout> : null}

      <DetailSection icon={MessageSquareText} title={t('smsCampaigns.textLabel')} description={t('smsCampaigns.hint')}>
        <div className="space-y-3">
          <Textarea
            value={text}
            maxLength={view?.textMax ?? PROMO_TEXT_MAX}
            rows={3}
            disabled={locked}
            placeholder={t('smsCampaigns.placeholder')}
            onChange={(e) => setText(e.target.value)}
          />
          {view && !textDirty && view.full ? (
            <div className="rounded-lg bg-muted/50 px-3 py-2.5 text-sm">
              <p className="mb-1 text-xs text-muted-foreground">
                {t('smsCampaigns.preview', { parts: view.parts, chars: view.full.length })}
              </p>
              <p className="break-words">{view.full}</p>
            </div>
          ) : null}
          {view && !textDirty && view.problem === 'too_long' ? (
            <InfoCallout tone="warning">{t('smsCampaigns.problem.too_long')}</InfoCallout>
          ) : null}
          {view?.stale ? <InfoCallout tone="warning">{t('smsCampaigns.stale')}</InfoCallout> : null}
        </div>
      </DetailSection>

      <DetailSection icon={Users} title={t('smsCampaigns.audienceLabel')} description={t('smsCampaigns.recipientsHint')}>
        <div className="space-y-4">
          <ChoiceCards
            columns={3}
            value={audience.kind}
            disabled={locked}
            onChange={(k) =>
              setAudience(k === 'inactive' ? { kind: k, days: audience.days ?? PROMO_INACTIVE_DAYS_DEFAULT } : { kind: k })
            }
            options={options}
          />
          {audience.kind === 'inactive' ? (
            <div className="space-y-1.5">
              <Label>{t('smsCampaigns.daysLabel')}</Label>
              <div className="flex flex-wrap gap-2">
                {PROMO_INACTIVE_DAYS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={locked}
                    onClick={() => setAudience({ kind: 'inactive', days: d })}
                    className={cn(
                      'rounded-full px-3 py-1.5 text-sm ring-1 transition-colors disabled:opacity-60',
                      audience.days === d
                        ? 'bg-primary text-primary-foreground ring-primary'
                        : 'bg-card ring-border hover:bg-muted',
                    )}
                  >
                    {d} {t('smsCampaigns.daysSuffix')}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label={t('smsCampaigns.recipients')} value={t('smsCampaigns.people', { count: recipients })} />
            <Stat label={t('smsCampaigns.estimate')} value={formatMoney(estimate)} />
            <Stat
              label={t('smsCampaigns.balance')}
              value={formatMoney(balance)}
              warn={balance < estimate && estimate > 0}
              hint={balance < estimate && estimate > 0 ? t('smsCampaigns.notEnough') : undefined}
            />
          </div>
        </div>
      </DetailSection>

      {view ? <SendSection view={view} dirty={dirty} /> : null}

      {!view ? (
        <div className="flex justify-end gap-2">
          <Button variant="ghost" asChild>
            <Link to="/promo-sms">{t('common.actions.cancel')}</Link>
          </Button>
          <Button onClick={saveNew} disabled={create.isPending || !available || !text.trim()}>
            {t('smsCampaigns.create')}
          </Button>
        </div>
      ) : dirty && !locked ? (
        <UnsavedChangesBar centered saving={update.isPending} onCancel={reset} onSave={saveEdits} />
      ) : null}
    </div>
  );
}

const MODERATION_TONE = { moderation: 'warning', approved: 'success', rejected: 'danger' } as const;

/** Moderatsiya va yuborish — saqlangan xabarnomada. */
function SendSection({ view, dirty }: { view: PromoSmsView; dirty: boolean }) {
  const { t } = useTranslation();
  const submit = useSubmitPromoSms(view.id);
  const canSubmit =
    !dirty && !!view.full && !view.problem && !promoSmsLocked(view.send.status) &&
    (view.moderation === null || view.moderation === 'rejected');

  return (
    <DetailSection
      icon={Send}
      title={t('smsCampaigns.send.title')}
      description={t('smsCampaigns.send.rules')}
      action={
        view.moderation ? (
          <Badge variant={MODERATION_TONE[view.moderation]}>{t(`smsCampaigns.moderation.${view.moderation}`)}</Badge>
        ) : null
      }
    >
      <div className="space-y-3">
        {canSubmit ? (
          <div className="space-y-1.5">
            <Button type="button" disabled={submit.isPending || !view.submitAllowed} onClick={() => submit.mutate(undefined)}>
              {t('smsCampaigns.submit')}
            </Button>
            {!view.submitAllowed ? <p className="text-xs text-muted-foreground">{t('smsCampaigns.localOnly')}</p> : null}
          </div>
        ) : null}
        {view.moderation === 'moderation' ? (
          <p className="text-sm text-muted-foreground">{t('smsCampaigns.moderationWait')}</p>
        ) : null}
        {view.moderation === 'approved' && !view.stale && !dirty ? <SendBlock view={view} /> : null}
      </div>
    </DetailSection>
  );
}

const KNOWN_ERRORS = ['by_owner', 'not_approved', 'text_changed', 'sms_off', 'no_recipients', 'eskiz_low', 'balance'] as const;

function SendBlock({ view }: { view: PromoSmsView }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const schedule = useSchedulePromoSms(view.id);
  const cancel = useCancelPromoSms(view.id);
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [date, setDate] = useState(() => tashkentDateKey(new Date()));
  const [time, setTime] = useState('10:00');
  const s = view.send;

  useEffect(() => {
    if (schedule.isSuccess) setWhen('now');
  }, [schedule.isSuccess]);

  if (s.status === 'scheduled') {
    return (
      <div className="space-y-3 rounded-lg p-3 ring-1 ring-border">
        <p className="text-sm font-medium">
          {t('smsCampaigns.send.scheduled', { when: s.sendAt ? formatDateTime(s.sendAt) : '' })}
        </p>
        <p className="text-xs text-muted-foreground">{t('smsCampaigns.send.scheduledHint')}</p>
        <Button type="button" variant="outline" size="sm" disabled={cancel.isPending} onClick={() => cancel.mutate(undefined)}>
          {t('smsCampaigns.send.cancel')}
        </Button>
      </div>
    );
  }
  if (s.status === 'sending' || s.status === 'sent') return <SendProgress send={s} />;

  const canSend = view.recipients > 0 && view.enough;
  return (
    <div className="space-y-3">
      {s.status === 'cancelled' && s.error ? (
        <InfoCallout tone={s.error === 'by_owner' ? 'info' : 'warning'}>
          {(KNOWN_ERRORS as readonly string[]).includes(s.error)
            ? t(`smsCampaigns.send.error.${s.error as (typeof KNOWN_ERRORS)[number]}`)
            : t('smsCampaigns.send.error.other')}
        </InfoCallout>
      ) : null}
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
            <Label>{t('smsCampaigns.send.date')}</Label>
            <Input type="date" value={date} min={tashkentDateKey(new Date())} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{t('smsCampaigns.send.time')}</Label>
            <Select value={time} onValueChange={setTime}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BOT_SEND_HOURS.map((h) => (
                  <SelectItem key={h} value={h}>
                    {h}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : null}
      <Button
        type="button"
        disabled={!canSend || schedule.isPending}
        onClick={() => schedule.mutate(when === 'now' ? null : tashkentIso(date, time))}
      >
        {t('smsCampaigns.send.confirm', { count: view.recipients, sum: formatMoney(view.estimate) })}
      </Button>
      {view.recipients === 0 ? <p className="text-xs text-muted-foreground">{t('smsCampaigns.send.noRecipients')}</p> : null}
    </div>
  );
}

function SendProgress({ send }: { send: PromoSmsSend }) {
  const { t } = useTranslation();
  const settled = send.cost !== null;
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">
        {send.status === 'sent'
          ? t('smsCampaigns.send.done', { count: send.sent })
          : t('smsCampaigns.send.sending', { sent: send.sent, total: send.total })}
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={t('smsCampaigns.send.delivered')} value={String(send.delivered)} />
        <Stat label={t('smsCampaigns.send.failed')} value={String(send.failed)} warn={send.failed > 0} />
        <Stat
          label={settled ? t('smsCampaigns.send.cost') : t('smsCampaigns.send.reserved')}
          value={formatMoney((settled ? send.cost : send.reserved) ?? 0)}
          hint={settled ? undefined : t('smsCampaigns.send.reservedHint')}
        />
      </div>
      {send.skipped > 0 ? (
        <p className="text-xs text-muted-foreground">{t('smsCampaigns.send.skipped', { count: send.skipped })}</p>
      ) : null}
    </div>
  );
}

function Stat({ label, value, hint, warn }: { label: string; value: string; hint?: string; warn?: boolean }) {
  return (
    <div className="rounded-lg bg-muted/40 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={warn ? 'text-lg font-semibold text-destructive' : 'text-lg font-semibold'}>{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
