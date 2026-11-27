import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Newspaper, Send } from 'lucide-react';
import { EmptyState, ImageUpload, InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useFormatDate, useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { cn } from '@/lib/utils';
import {
  BOT_SEND_HOURS,
  announcementsApi,
  tashkentDateKey,
  tashkentIso,
  tashkentTime,
  useAnnouncement,
  useAnnouncementAudience,
  useAnnouncements,
  useSaveAnnouncement,
  type Announcement,
  type AnnouncementAudience,
  type AnnouncementButton,
  type AnnouncementInput,
  type AnnouncementKind,
} from '@/modules/announcements';
import { usePortfolioServices } from '@/modules/portfolio';

const KINDS: AnnouncementKind[] = ['promo', 'news', 'notice'];
const BUTTONS: AnnouncementButton[] = ['order', 'details', 'none'];
const AUDIENCES: AnnouncementAudience[] = ['all', 'customers', 'prospects'];
const ALL = '__all';

type Draft = {
  kind: AnnouncementKind;
  title: string;
  body: string;
  photo: string | null;
  button: AnnouncementButton;
  serviceId: string | null;
  audience: AnnouncementAudience;
  startDate: string;
  endDate: string;
  pinned: boolean;
  sendToBot: boolean;
  botWhen: 'start' | 'other';
  botDate: string;
  botTime: string;
};

function draftOf(a: Announcement | undefined): Draft {
  const today = tashkentDateKey(new Date());
  if (!a) {
    return {
      kind: 'promo',
      title: '',
      body: '',
      photo: null,
      button: 'order',
      serviceId: null,
      audience: 'all',
      startDate: today,
      endDate: '',
      pinned: false,
      sendToBot: false,
      botWhen: 'start',
      botDate: today,
      botTime: '10:00',
    };
  }
  const sendAt = a.bot.sendAt;
  const startKey = tashkentDateKey(a.startsAt);
  return {
    kind: a.kind,
    title: a.title,
    body: a.body,
    photo: a.photo,
    button: a.button,
    serviceId: a.serviceId,
    audience: a.audience,
    startDate: startKey,
    endDate: a.endsAt ? tashkentDateKey(a.endsAt) : '',
    pinned: a.pinned,
    sendToBot: a.bot.status !== null || !!sendAt,
    botWhen: sendAt && Math.abs(new Date(sendAt).getTime() - new Date(a.startsAt).getTime()) > 60_000 ? 'other' : 'start',
    botDate: sendAt ? tashkentDateKey(sendAt) : startKey,
    botTime: sendAt ? tashkentTime(sendAt) : '10:00',
  };
}

/** E'lon formasi — yangi yoki mavjud (`/announcements/new`, `/announcements/:id`). */
export function AnnouncementFormPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const { t } = useTranslation();
  const existing = useAnnouncement(isNew ? null : id!);
  if (!isNew && existing.isLoading) return <LoadingState />;
  if (!isNew && !existing.data) {
    return <EmptyState scene="notFound" title={t('announcements.form.notFound')} />;
  }
  return <AnnouncementForm key={existing.data?.id ?? 'new'} existing={existing.data} />;
}

function AnnouncementForm({ existing }: { existing: Announcement | undefined }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const navigate = useNavigate();
  const [d, setD] = useState<Draft>(() => draftOf(existing));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));
  const [uploading, setUploading] = useState(false);
  const services = usePortfolioServices();
  const audience = useAnnouncementAudience(d.audience);
  const list = useAnnouncements();
  const save = useSaveAnnouncement();

  const botReady = list.data?.botReady !== false;
  const botLocked =
    existing?.bot.status === 'sending' ||
    existing?.bot.status === 'sent' ||
    existing?.bot.status === 'cancelled';
  const published = existing?.status === 'published';

  // Bot ulanmagan bo'lsa yuborish o'chiq — saqlangan niyat ham yuborilmaydi.
  const sendToBot = d.sendToBot && (botReady || botLocked);

  const startsAtIso = useMemo(() => {
    const today = tashkentDateKey(new Date());
    // Bugun — darhol; keyingi kun — o'sha kunning boshidan.
    if (existing && tashkentDateKey(existing.startsAt) === d.startDate) return existing.startsAt;
    return d.startDate <= today ? new Date().toISOString() : tashkentIso(d.startDate, '00:00');
  }, [d.startDate, existing]);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      set('photo', await announcementsApi.uploadPhoto(file));
    } catch {
      appToast.error(t('announcements.form.uploadFailed'));
    } finally {
      setUploading(false);
    }
  };

  const submit = (status: 'draft' | 'published') => {
    if (!d.title.trim()) {
      appToast.error(t('announcements.form.titleRequired'));
      return;
    }
    const input: AnnouncementInput = {
      kind: d.kind,
      title: d.title,
      body: d.body,
      photo: d.photo,
      button: d.button,
      serviceId: d.button === 'order' ? d.serviceId : null,
      audience: d.audience,
      status,
      startsAt: startsAtIso,
      endsAt: d.endDate ? tashkentIso(d.endDate, '23:59') : null,
      pinned: d.pinned,
    };
    if (!botLocked) {
      input.sendToBot = sendToBot;
      input.botSendAt = sendToBot
        ? d.botWhen === 'other'
          ? tashkentIso(d.botDate, d.botTime)
          : startsAtIso
        : null;
    }
    save.mutate(
      { id: existing?.id ?? null, input },
      {
        onSuccess: () => {
          appToast.success(
            status === 'published' && !published
              ? 'announcements.form.published'
              : 'announcements.form.saved',
          );
          navigate('/announcements');
        },
        onError: (e) => appToast.fromError(e),
      },
    );
  };

  const botCount = audience.data?.bot ?? 0;

  return (
    <div className="mx-auto max-w-4xl space-y-4 pb-24">
      <div className="flex items-center gap-3">
        <Button asChild variant="outline" size="icon" aria-label={t('announcements.title')}>
          <Link to="/announcements">
            <ArrowLeft className="size-4" />
          </Link>
        </Button>
        <h1 className="flex-1 text-xl font-semibold sm:text-2xl">
          {existing ? t('announcements.form.edit') : t('announcements.form.new')}
        </h1>
      </div>

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <h2 className="text-base font-semibold">{t('announcements.section.content')}</h2>
          <div className="flex flex-col gap-4 sm:flex-row">
            <div className="sm:w-56 sm:shrink-0">
              <ImageUpload
                value={d.photo}
                onFileSelected={upload}
                onRemove={() => set('photo', null)}
                isUploading={uploading}
                hint={t('announcements.form.photoHint')}
              />
            </div>
            <div className="flex-1 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="ann-title">{t('announcements.form.title')}</Label>
                <Input
                  id="ann-title"
                  value={d.title}
                  maxLength={120}
                  placeholder={t('announcements.form.titlePh')}
                  onChange={(e) => set('title', e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ann-body">{t('announcements.form.body')}</Label>
                <Textarea
                  id="ann-body"
                  rows={4}
                  value={d.body}
                  maxLength={800}
                  placeholder={t('announcements.form.bodyPh')}
                  onChange={(e) => set('body', e.target.value)}
                />
                <p className="text-right text-xs text-muted-foreground tabular-nums">
                  {d.body.length} / 800
                </p>
              </div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t('announcements.form.kind')}>
              <Select value={d.kind} onValueChange={(v) => set('kind', v as AnnouncementKind)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {KINDS.map((k) => (
                    <SelectItem key={k} value={k}>{t(`announcements.kind.${k}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t('announcements.form.button')}>
              <Select value={d.button} onValueChange={(v) => set('button', v as AnnouncementButton)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BUTTONS.map((b) => (
                    <SelectItem key={b} value={b}>{t(`announcements.button.${b}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {d.button === 'order' ? (
              <Field label={t('announcements.form.service')}>
                <Select
                  value={d.serviceId ?? ALL}
                  onValueChange={(v) => set('serviceId', v === ALL ? null : v)}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>{t('announcements.form.serviceAll')}</SelectItem>
                    {(services.data ?? []).map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <h2 className="text-base font-semibold">{t('announcements.section.kabinet')}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t('announcements.form.startsAt')}>
              <Input type="date" value={d.startDate} onChange={(e) => set('startDate', e.target.value)} />
            </Field>
            <Field label={t('announcements.form.endsAt')} hint={t('announcements.form.endsAtHint')}>
              <Input
                type="date"
                value={d.endDate}
                min={d.startDate}
                onChange={(e) => set('endDate', e.target.value)}
              />
            </Field>
            <Field label={t('announcements.form.audience')}>
              <Select value={d.audience} onValueChange={(v) => set('audience', v as AnnouncementAudience)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {AUDIENCES.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a === d.audience && audience.data
                        ? t('announcements.form.audienceCount', {
                            label: t(`announcements.audience.${a}`),
                            count: audience.data.total,
                          })
                        : t(`announcements.audience.${a}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <label className="flex items-center gap-3 text-sm">
            <Switch checked={d.pinned} onCheckedChange={(v) => set('pinned', v)} />
            {t('announcements.form.pinned')}
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold">{t('announcements.section.bot')}</h2>
              <p className="text-sm text-muted-foreground">{t('announcements.bot.hint')}</p>
            </div>
            <Switch
              checked={sendToBot}
              disabled={botLocked || !botReady}
              onCheckedChange={(v) => set('sendToBot', v)}
              aria-label={t('announcements.section.bot')}
            />
          </div>

          {!botReady && !botLocked ? (
            <InfoCallout tone="info">{t('announcements.bot.notReady')}</InfoCallout>
          ) : null}
          {botLocked ? (
            <InfoCallout tone="info">{t('announcements.bot.locked')}</InfoCallout>
          ) : null}

          {sendToBot && !botLocked ? (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <Count label={t('announcements.bot.goes')} value={t('announcements.bot.people', { count: botCount })} />
                <Count
                  label={t('announcements.bot.notLinked')}
                  value={t('announcements.bot.people', { count: audience.data?.notLinked ?? 0 })}
                  hint={t('announcements.bot.notLinkedHint')}
                />
                <Count
                  label={t('announcements.bot.optedOut')}
                  value={t('announcements.bot.people', { count: audience.data?.optedOut ?? 0 })}
                  hint={t('announcements.bot.optedOutHint')}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <ChoiceChip active={d.botWhen === 'start'} onClick={() => set('botWhen', 'start')}>
                  {t('announcements.bot.whenStartAt', { date: formatDateTime(startsAtIso) })}
                </ChoiceChip>
                <ChoiceChip active={d.botWhen === 'other'} onClick={() => set('botWhen', 'other')}>
                  {t('announcements.bot.whenOther')}
                </ChoiceChip>
              </div>
              {d.botWhen === 'other' ? (
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label={t('announcements.bot.date')}>
                    <Input
                      type="date"
                      value={d.botDate}
                      min={tashkentDateKey(new Date())}
                      onChange={(e) => set('botDate', e.target.value)}
                    />
                  </Field>
                  <Field label={t('announcements.bot.time')}>
                    <Select value={d.botTime} onValueChange={(v) => set('botTime', v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {BOT_SEND_HOURS.map((h) => (
                          <SelectItem key={h} value={h}>{h}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
              ) : null}
              <InfoCallout tone="warning">{t('announcements.bot.rules')}</InfoCallout>
            </>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex flex-wrap justify-end gap-2">
        {published ? (
          <Button onClick={() => submit('published')} disabled={save.isPending || uploading}>
            {t('announcements.form.save')}
          </Button>
        ) : (
          <>
            <Button
              variant="outline"
              onClick={() => submit('draft')}
              disabled={save.isPending || uploading}
            >
              {t('announcements.form.saveDraft')}
            </Button>
            <Button onClick={() => submit('published')} disabled={save.isPending || uploading}>
              {sendToBot ? <Send className="size-4" /> : <Newspaper className="size-4" />}
              {sendToBot
                ? t('announcements.form.publishSend', { count: botCount })
                : t('announcements.form.publish')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function Count({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-border/60 px-3.5 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function ChoiceChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'rounded-lg border px-3.5 py-2 text-sm transition-colors',
        active
          ? 'border-primary bg-primary/10 font-medium text-primary'
          : 'border-border text-foreground hover:bg-muted/50',
      )}
    >
      {children}
    </button>
  );
}
