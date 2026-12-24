import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Megaphone,
  BadgePercent,
  CalendarClock,
  CalendarDays,
  Clock,
  FileText,
  MessageSquareText,
  MousePointerClick,
  Newspaper,
  Send,
  ShoppingBag,
  UserCheck,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  ChoiceCards,
  DetailHeader,
  DetailSection,
  EmptyState,
  ImageUpload,
  InfoCallout,
  LoadingState,
  UnsavedChangesBar,
} from '@/components/common';
import { DateField } from '@/components/ui/date-field';
import { Button } from '@/components/ui/button';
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
import { itemOf, serviceItems, usePortfolioServices } from '@/modules/portfolio';

const KINDS: AnnouncementKind[] = ['promo', 'news', 'notice'];
const BUTTONS: AnnouncementButton[] = ['order', 'details', 'none'];
const AUDIENCES: AnnouncementAudience[] = ['all', 'customers', 'prospects'];
const ALL = '__all';
const KIND_ICON: Record<AnnouncementKind, LucideIcon> = { promo: BadgePercent, news: Newspaper, notice: Clock };
const BUTTON_ICON: Record<AnnouncementButton, LucideIcon> = {
  order: ShoppingBag,
  details: FileText,
  none: MessageSquareText,
};
const AUDIENCE_ICON: Record<AnnouncementAudience, LucideIcon> = {
  all: Users,
  customers: UserCheck,
  prospects: UserPlus,
};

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

/**
 * `prefill` — yangi e'lon tayyor matn bilan (aksiya sahifasidagi «E'lon yaratish»:
 * `?title=&body=&audience=&until=` — kod, chegirma va aksiyaning oxirgi kuni yozilgan; e'lon aksiyaga matndagi kod orqali
 * bog'lanadi, `promotion-delivery.ts`).
 */
function draftOf(a: Announcement | undefined, prefill?: { title: string; body: string; audience?: AnnouncementAudience; until?: string }): Draft {
  const today = tashkentDateKey(new Date());
  if (!a) {
    return {
      kind: 'promo',
      title: (prefill?.title ?? '').slice(0, 120),
      body: (prefill?.body ?? '').slice(0, 800),
      photo: null,
      button: 'order',
      serviceId: null,
      audience: prefill?.audience ?? 'all',
      startDate: today,
      endDate: prefill?.until ?? '',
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

/** E'lon formasi — yangi yoki mavjud (`/announcements/new`, `/announcements/:id/edit`). */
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
  const [params] = useSearchParams();
  const [d, setD] = useState<Draft>(() =>
    draftOf(existing, {
      title: params.get('title') ?? '',
      body: params.get('body') ?? '',
      audience: params.get('audience') === 'prospects' ? 'prospects' : 'all',
      until: /^\d{4}-\d{2}-\d{2}$/.test(params.get('until') ?? '') ? params.get('until')! : '',
    }),
  );
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));
  const [uploading, setUploading] = useState(false);
  const services = usePortfolioServices();
  const items = useMemo(() => serviceItems(services.data ?? []), [services.data]);
  const audience = useAnnouncementAudience(d.audience);
  // Har variantning soni — tanlov kartasida («Hammaga · 7 kishi»).
  const audAll = useAnnouncementAudience('all');
  const audCustomers = useAnnouncementAudience('customers');
  const audProspects = useAnnouncementAudience('prospects');
  const audCount: Record<AnnouncementAudience, number | undefined> = {
    all: audAll.data?.total,
    customers: audCustomers.data?.total,
    prospects: audProspects.data?.total,
  };
  const initial = useMemo(() => JSON.stringify(draftOf(existing)), [existing]);
  const dirty = JSON.stringify(d) !== initial;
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

  // Kun o'zgarmagan bo'lsa asl vaqt qoladi: «Tugatish» bosilgan kuni matn
  // tuzatilganda muddat 23:59 ga surilib, e'lon mijozda qayta yonardi.
  const endsAtIso = !d.endDate
    ? null
    : existing?.endsAt && tashkentDateKey(existing.endsAt) === d.endDate
      ? existing.endsAt
      : tashkentIso(d.endDate, '23:59');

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
      endsAt: endsAtIso,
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
        onSuccess: (saved) => {
          appToast.success(
            status === 'published' && !published
              ? 'announcements.form.published'
              : 'announcements.form.saved',
          );
          navigate(`/announcements/${saved.id}`);
        },
        onError: (e) => appToast.fromError(e),
      },
    );
  };

  const botCount = audience.data?.bot ?? 0;
  const busy = save.isPending || uploading;
  const backTo = existing
    ? { to: `/announcements/${existing.id}`, label: existing.title }
    : { to: '/announcements', label: t('announcements.title') };

  return (
    <div className="space-y-5 pb-28">
      <DetailHeader
        icon={Megaphone}
        back={backTo}
        title={existing ? t('announcements.form.edit') : t('announcements.form.new')}
        description={existing ? t('announcements.editHint') : t('announcements.newHint')}
      />

      <DetailSection icon={FileText} title={t('announcements.section.content')} description={t('announcements.sectionHint.content')}>
        <div className="space-y-4">
          <ImageUpload
            value={d.photo}
            onFileSelected={upload}
            onRemove={() => set('photo', null)}
            isUploading={uploading}
            hint={t('announcements.form.photoHint')}
          />
          <Field label={t('announcements.form.title')} htmlFor="ann-title">
            <Input
              id="ann-title"
              value={d.title}
              maxLength={120}
              placeholder={t('announcements.form.titlePh')}
              onChange={(e) => set('title', e.target.value)}
            />
          </Field>
          <Field label={t('announcements.form.body')} htmlFor="ann-body" hint={`${d.body.length} / 800`}>
            <Textarea
              id="ann-body"
              rows={4}
              value={d.body}
              maxLength={800}
              placeholder={t('announcements.form.bodyPh')}
              onChange={(e) => set('body', e.target.value)}
            />
          </Field>
          <Field label={t('announcements.form.kind')}>
            <ChoiceCards
              value={d.kind}
              onChange={(v) => set('kind', v)}
              options={KINDS.map((k) => ({ value: k, label: t(`announcements.kind.${k}`), icon: KIND_ICON[k] }))}
            />
          </Field>
        </div>
      </DetailSection>

      <DetailSection icon={MousePointerClick} title={t('announcements.sectionTitle.action')} description={t('announcements.sectionHint.action')}>
        <div className="space-y-4">
          <ChoiceCards
            value={d.button}
            onChange={(v) => set('button', v)}
            options={BUTTONS.map((b) => ({
              value: b,
              icon: BUTTON_ICON[b],
              label: t(`announcements.button.${b}`),
              hint: t(`announcements.buttonHint.${b}`),
            }))}
          />
          {d.button === 'order' ? (
            <Field label={t('announcements.form.service')}>
              <Select
                value={itemOf(items, d.serviceId)?.ids[0] ?? ALL}
                onValueChange={(v) => set('serviceId', v === ALL ? null : v)}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t('announcements.form.serviceAll')}</SelectItem>
                  {items.map((i) => (
                    <SelectItem key={i.ids[0]} value={i.ids[0]}>{i.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
        </div>
      </DetailSection>

      <DetailSection icon={CalendarDays} title={t('announcements.sectionTitle.when')} description={t('announcements.sectionHint.when')}>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('announcements.form.startsAt')}>
              <DateField value={d.startDate} onChange={(next) => set('startDate', next)} />
            </Field>
            <Field label={t('announcements.form.endsAt')} hint={t('announcements.form.endsAtHint')}>
              <DateField value={d.endDate} min={d.startDate} onChange={(next) => set('endDate', next)} />
            </Field>
          </div>
          <Field label={t('announcements.form.audience')}>
            <ChoiceCards
              value={d.audience}
              onChange={(v) => set('audience', v)}
              options={AUDIENCES.map((a) => ({
                value: a,
                icon: AUDIENCE_ICON[a],
                label: t(`announcements.audience.${a}`),
                hint: audCount[a] !== undefined ? t('announcements.view.people', { count: audCount[a] }) : undefined,
              }))}
            />
          </Field>
          <label className="flex items-center gap-3 text-sm">
            <Switch checked={d.pinned} onCheckedChange={(v) => set('pinned', v)} />
            {t('announcements.form.pinned')}
          </label>
        </div>
      </DetailSection>

      <DetailSection
        icon={Send}
        tone="info"
        title={t('announcements.section.bot')}
        description={botLocked ? t('announcements.bot.locked') : t('announcements.bot.hint')}
        action={
          <Switch
            checked={sendToBot}
            disabled={botLocked || !botReady}
            onCheckedChange={(v) => set('sendToBot', v)}
            aria-label={t('announcements.section.bot')}
          />
        }
      >
        {!botReady && !botLocked ? (
          <InfoCallout tone="info">{t('announcements.bot.notReady')}</InfoCallout>
        ) : sendToBot && !botLocked ? (
          <div className="space-y-4">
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
            <ChoiceCards
              columns={2}
              value={d.botWhen}
              onChange={(v) => set('botWhen', v)}
              options={[
                { value: 'start', icon: Send, label: t('announcements.bot.whenStart'), hint: formatDateTime(startsAtIso) },
                { value: 'other', icon: CalendarClock, label: t('announcements.bot.whenOther') },
              ]}
            />
            {d.botWhen === 'other' ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t('announcements.bot.date')}>
                  <DateField
                    value={d.botDate}
                    min={tashkentDateKey(new Date())}
                    onChange={(next) => set('botDate', next)}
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
          </div>
        ) : null}
      </DetailSection>

      {published ? (
        dirty ? (
          <UnsavedChangesBar
            saving={busy}
            onCancel={() => setD(draftOf(existing))}
            onSave={() => submit('published')}
          />
        ) : null
      ) : (
        // Yangi va qoralama — ikki yo'l (qoralama / e'lon qilish), pastda yopishgan.
        <div className="pointer-events-none sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 mr-16 lg:bottom-9 lg:mr-[4.5rem] xl:mr-0">
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2 rounded-2xl bg-card/95 p-2 shadow-xl ring-1 ring-border backdrop-blur-md">
            <Button variant="ghost" className="h-10 rounded-xl" asChild>
              <Link to={backTo.to}>{t('common.actions.cancel')}</Link>
            </Button>
            <Button variant="outline" className="h-10 rounded-xl" onClick={() => submit('draft')} disabled={busy}>
              {t('announcements.form.saveDraft')}
            </Button>
            <Button className="h-10 rounded-xl" onClick={() => submit('published')} disabled={busy}>
              {sendToBot ? <Send className="size-4" /> : <Newspaper className="size-4" />}
              {sendToBot
                ? t('announcements.form.publishSend', { count: botCount })
                : t('announcements.form.publish')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function Count({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-muted/50 px-3.5 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
