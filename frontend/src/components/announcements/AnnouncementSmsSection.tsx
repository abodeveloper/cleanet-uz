import { useState } from 'react';
import { CalendarClock, MessageSquareText, Send } from 'lucide-react';
import { ChoiceCards, DetailSection, InfoCallout } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import {
  useAnnouncementSms,
  useCancelAnnouncementSms,
  useScheduleAnnouncementSms,
  useSetAnnouncementSmsText,
  useSubmitAnnouncementSms,
  type AnnouncementSmsSend,
  type AnnouncementSmsView,
} from '@/modules/announcement-sms';
import { BOT_SEND_HOURS, tashkentDateKey, tashkentIso } from '@/modules/announcements';

/**
 * E'lonning SMS (reklama) kanali: matn → Eskiz moderatsiyasi → (keyin)
 * yuborish. Faqat ROZI mijozlarga, korxona SMS balansidan. Korxonada SMS
 * o'chiq bo'lsa bo'lim chizilmaydi. Saqlash o'z tugmasi bilan — matn
 * o'zgarsa moderatsiya qayta boshlanadi (bu e'lon formasidan alohida qaror).
 */
export function AnnouncementSmsSection({ id }: { id: string }) {
  const { data } = useAnnouncementSms(id);
  if (!data?.available) return null;
  return <SmsBody id={id} data={data} />;
}

const MODERATION_TONE = {
  moderation: 'warning',
  approved: 'success',
  rejected: 'danger',
} as const;

function SmsBody({ id, data }: { id: string; data: AnnouncementSmsView }) {
  const { t } = useTranslation();
  const [text, setText] = useState(data.text);
  const save = useSetAnnouncementSmsText(id);
  const submit = useSubmitAnnouncementSms(id);
  const dirty = text.trim() !== data.text.trim();
  const sendStatus = data.send.status;
  const locked = sendStatus === 'sending' || sendStatus === 'sent' || sendStatus === 'scheduled';
  const canSubmit =
    !dirty && !!data.full && !data.problem && (data.moderation === null || data.moderation === 'rejected');

  return (
    <DetailSection
      icon={MessageSquareText}
      title={t('announcementSms.title')}
      description={t('announcementSms.hint')}
      action={
        data.moderation ? (
          <Badge variant={MODERATION_TONE[data.moderation]}>{t(`announcementSms.moderation.${data.moderation}`)}</Badge>
        ) : null
      }
    >
      <div className="space-y-4">
        <Textarea
          value={text}
          maxLength={data.textMax}
          rows={3}
          disabled={locked}
          placeholder={t('announcementSms.placeholder')}
          onChange={(e) => setText(e.target.value)}
        />
        {!dirty && data.full ? (
          <div className="rounded-lg bg-muted/50 px-3 py-2.5 text-sm">
            <p className="mb-1 text-xs text-muted-foreground">
              {t('announcementSms.preview', { parts: data.parts, chars: data.full.length })}
            </p>
            <p className="break-words">{data.full}</p>
          </div>
        ) : null}
        {!dirty && data.problem && data.problem !== 'empty' ? (
          <InfoCallout tone="warning">{t(`announcementSms.problem.${data.problem}`)}</InfoCallout>
        ) : null}
        {data.stale ? <InfoCallout tone="warning">{t('announcementSms.stale')}</InfoCallout> : null}

        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label={t('announcementSms.recipients')} value={t('announcementSms.people', { count: data.recipients })} hint={t('announcementSms.recipientsHint')} />
          <Stat label={t('announcementSms.estimate')} value={formatMoney(data.estimate)} />
          <Stat
            label={t('announcementSms.balance')}
            value={formatMoney(data.balance)}
            warn={!data.enough && data.estimate > 0}
            hint={!data.enough && data.estimate > 0 ? t('announcementSms.notEnough') : undefined}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dirty ? (
            <Button type="button" variant="outline" disabled={save.isPending} onClick={() => save.mutate(text)}>
              {t('announcementSms.saveText')}
            </Button>
          ) : null}
          {canSubmit ? (
            <Button type="button" disabled={submit.isPending || !data.submitAllowed} onClick={() => submit.mutate()}>
              {t('announcementSms.submit')}
            </Button>
          ) : null}
        </div>
        {canSubmit && !data.submitAllowed ? (
          <p className="text-xs text-muted-foreground">{t('announcementSms.localOnly')}</p>
        ) : null}
        {data.moderation === 'approved' && !data.stale && !dirty ? <SendBlock id={id} data={data} /> : null}
      </div>
    </DetailSection>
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

const KNOWN_ERRORS = [
  'by_owner',
  'not_published',
  'ended',
  'not_approved',
  'text_changed',
  'sms_off',
  'no_recipients',
  'eskiz_low',
  'balance',
] as const;

/**
 * Tasdiqlangan matnni yuborish: rejalashtirish (hozir yoki aniq vaqt) →
 * jarayon (ketdi / yetdi / yetmadi) → yakun (haqiqiy narx). Kechasi
 * (21:00–09:00) yuborilmaydi — server vaqtni ertalabga suradi.
 */
function SendBlock({ id, data }: { id: string; data: AnnouncementSmsView }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const schedule = useScheduleAnnouncementSms(id);
  const cancel = useCancelAnnouncementSms(id);
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [date, setDate] = useState(() => tashkentDateKey(new Date()));
  const [time, setTime] = useState('10:00');
  const s = data.send;

  if (s.status === 'scheduled') {
    return (
      <div className="space-y-3 rounded-lg p-3 ring-1 ring-border">
        <p className="text-sm font-medium">
          {t('announcementSms.send.scheduled', { when: s.sendAt ? formatDateTime(s.sendAt) : '' })}
        </p>
        <p className="text-xs text-muted-foreground">{t('announcementSms.send.scheduledHint')}</p>
        <Button type="button" variant="outline" size="sm" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
          {t('announcementSms.send.cancel')}
        </Button>
      </div>
    );
  }

  if (s.status === 'sending' || s.status === 'sent') {
    return <SendProgress send={s} />;
  }

  const canSend = data.recipients > 0 && data.enough;
  return (
    <div className="space-y-3 rounded-lg p-3 ring-1 ring-border">
      <p className="text-sm font-medium">{t('announcementSms.send.title')}</p>
      {s.status === 'cancelled' && s.error ? (
        <InfoCallout tone={s.error === 'by_owner' ? 'info' : 'warning'}>
          {(KNOWN_ERRORS as readonly string[]).includes(s.error)
            ? t(`announcementSms.send.error.${s.error as (typeof KNOWN_ERRORS)[number]}`)
            : t('announcementSms.send.error.other')}
        </InfoCallout>
      ) : null}
      <ChoiceCards
        columns={2}
        value={when}
        onChange={(v) => setWhen(v)}
        options={[
          { value: 'now', icon: Send, label: t('announcementSms.send.now') },
          { value: 'later', icon: CalendarClock, label: t('announcementSms.send.later') },
        ]}
      />
      {when === 'later' ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>{t('announcementSms.send.date')}</Label>
            <Input type="date" value={date} min={tashkentDateKey(new Date())} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{t('announcementSms.send.time')}</Label>
            <Select value={time} onValueChange={setTime}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {BOT_SEND_HOURS.map((h) => (
                  <SelectItem key={h} value={h}>{h}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">{t('announcementSms.send.rules')}</p>
      <Button
        type="button"
        disabled={!canSend || schedule.isPending}
        onClick={() => schedule.mutate(when === 'now' ? null : tashkentIso(date, time))}
      >
        {t('announcementSms.send.confirm', { count: data.recipients, sum: formatMoney(data.estimate) })}
      </Button>
      {data.recipients === 0 ? (
        <p className="text-xs text-muted-foreground">{t('announcementSms.send.noRecipients')}</p>
      ) : null}
    </div>
  );
}

function SendProgress({ send }: { send: AnnouncementSmsSend }) {
  const { t } = useTranslation();
  const total = send.total ?? 0;
  const done = send.status === 'sent';
  const settled = send.cost !== null;
  return (
    <div className="space-y-3 rounded-lg p-3 ring-1 ring-border">
      <p className="text-sm font-medium">
        {done
          ? t('announcementSms.send.done', { count: send.sent })
          : t('announcementSms.send.sending', { sent: send.sent, total })}
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={t('announcementSms.send.delivered')} value={String(send.delivered)} />
        <Stat label={t('announcementSms.send.failed')} value={String(send.failed)} warn={send.failed > 0} />
        <Stat
          label={settled ? t('announcementSms.send.cost') : t('announcementSms.send.reserved')}
          value={formatMoney((settled ? send.cost : send.reserved) ?? 0)}
          hint={settled ? undefined : t('announcementSms.send.reservedHint')}
        />
      </div>
      {send.skipped > 0 ? (
        <p className="text-xs text-muted-foreground">{t('announcementSms.send.skipped', { count: send.skipped })}</p>
      ) : null}
    </div>
  );
}
