import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BookOpen, Check, GripVertical, ImagePlus, Loader2, MoreHorizontal, Plus, Send, Sparkles, Trash2 } from 'lucide-react';
import {
  ConfirmDialog,
  DetailHeader,
  DetailSection,
  DetailStatus,
  EmptyState,
  ImageUpload,
  InfoCallout,
  LoadingState,
  UnsavedChangesBar,
} from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { serviceKindOf } from '@/components/illustrations/service-kind';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useFormatDate, useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import { useAiEnabled } from '@/modules/companies';
import { useAnnouncementAudience } from '@/modules/announcements';
import {
  articleSamples,
  articlesApi,
  serviceBaseName,
  useArticle,
  useArticleAiDraft,
  useArticles,
  useRemoveArticle,
  useSaveArticle,
  type Article,
  type ArticleInput,
  type ArticleStatus,
} from '@/modules/articles';
import { usePortfolioServices, type PortfolioServiceOption } from '@/modules/portfolio';

type Part = { key: number; title: string; text: string; photo: string | null };
type Draft = {
  title: string;
  summary: string;
  photo: string | null;
  parts: Part[];
  serviceId: string | null;
  sendToBot: boolean;
};

const MAX_PARTS = 20;
let nextKey = 1;
const part = (p: Partial<Part> = {}): Part => ({ title: '', text: '', photo: null, ...p, key: nextKey++ });

function draftOf(a: Article | undefined): Draft {
  if (!a) return { title: '', summary: '', photo: null, parts: [part()], serviceId: null, sendToBot: false };
  return {
    title: a.title,
    summary: a.summary,
    photo: a.photo,
    parts: a.sections.length ? a.sections.map((s) => part(s)) : [part()],
    serviceId: a.serviceId,
    sendToBot: a.bot.status !== null,
  };
}

/**
 * «Gilam yuvish (Oddiy)», «Gilam yuvish (Qalin tukli)» — bitta tanlov: maqola
 * buyum haqida, turini mijoz formada tanlaydi. Aks holda 20 dan ortiq tugma chiqardi.
 */
function serviceGroups(services: PortfolioServiceOption[]): { name: string; ids: string[] }[] {
  const groups = new Map<string, string[]>();
  for (const s of services) {
    const name = serviceBaseName(s.name);
    groups.set(name, [...(groups.get(name) ?? []), s.id]);
  }
  return [...groups].map(([name, ids]) => ({ name, ids }));
}

/** Taqqoslash uchun: `key` ekranga xos, bo'sh qism esa saqlanmaydi. */
const snapshot = (d: Draft) =>
  JSON.stringify({
    ...d,
    parts: d.parts.filter((p) => p.title || p.text || p.photo).map((p) => [p.title, p.text, p.photo]),
  });

/** Maqola yozish — yangi (`/articles/new`) yoki mavjud (`/articles/:id`). */
export function ArticleFormPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const existing = useArticle(id ?? null);
  const services = usePortfolioServices();
  // Namuna xizmatni oldindan tanlaydi — xizmatlar kelgach ochiladi.
  if ((id && existing.isLoading) || services.isLoading) return <LoadingState />;
  if (id && !existing.data) return <EmptyState scene="notFound" title={t('articles.form.notFound')} />;
  return <ArticleForm key={id ?? 'new'} existing={existing.data} services={services.data ?? []} />;
}

function ArticleForm({ existing, services }: { existing: Article | undefined; services: PortfolioServiceOption[] }) {
  const { t, locale } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [d, setD] = useState<Draft>(() => {
    const base = draftOf(existing);
    const sample = existing ? undefined : articleSamples(locale).find((s) => s.key === params.get('sample'));
    if (!sample) return base;
    return {
      ...base,
      title: sample.title,
      summary: sample.summary,
      parts: sample.sections.map((s) => part(s)),
      serviceId: services.find((s) => serviceKindOf(null, s.name) === sample.kind)?.id ?? null,
    };
  });
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));
  const [uploading, setUploading] = useState<number | null>(null);
  const [ask, setAsk] = useState<'ai' | 'draft' | 'remove' | null>(null);
  const list = useArticles();
  const audience = useAnnouncementAudience('all');
  const save = useSaveArticle();
  const remove = useRemoveArticle();
  const ai = useArticleAiDraft();
  const aiOn = useAiEnabled();

  const published = existing?.status === 'published';
  const bot = existing?.bot;
  // Yuborila boshlagani qaytarilmaydi; rejadagisini o'chirsa bo'ladi.
  const botLocked = !!bot?.status && bot.status !== 'scheduled';
  const botReady = list.data?.botReady !== false;
  const initial = useMemo(() => snapshot(draftOf(existing)), [existing]);
  const dirty = snapshot(d) !== initial;
  const busy = save.isPending || uploading !== null || ai.isPending;

  /** `0` — muqova, aks holda qism kaliti. */
  const upload = async (file: File, target: number) => {
    setUploading(target);
    try {
      const url = await articlesApi.uploadPhoto(file);
      setD((p) =>
        target === 0
          ? { ...p, photo: url }
          : { ...p, parts: p.parts.map((x) => (x.key === target ? { ...x, photo: url } : x)) },
      );
    } catch {
      appToast.error(t('articles.form.uploadFailed'));
    } finally {
      setUploading(null);
    }
  };

  const submit = (status: ArticleStatus) => {
    if (!d.title.trim()) return appToast.error(t('articles.form.titleRequired'));
    if (status === 'published' && !d.parts.some((p) => p.text.trim())) {
      return appToast.error(t('articles.form.textRequired'));
    }
    const input: ArticleInput = {
      title: d.title,
      summary: d.summary,
      photo: d.photo,
      sections: d.parts.map(({ title, text, photo }) => ({ title, text, photo })),
      serviceId: d.serviceId,
      status,
      ...(botLocked ? {} : { sendToBot: d.sendToBot && botReady }),
    };
    save.mutate(
      { id: existing?.id ?? null, input },
      {
        onSuccess: () => {
          setAsk(null);
          appToast.success(
            status === 'published'
              ? published
                ? 'articles.form.saved'
                : 'articles.form.published'
              : published
                ? 'articles.form.hidden'
                : 'articles.form.draftSaved',
          );
          navigate('/articles');
        },
        onError: (e) => appToast.fromError(e),
      },
    );
  };

  const writeWithAi = () => {
    setAsk(null);
    ai.mutate({ topic: d.title.trim(), locale }, {
      onSuccess: (r) => {
        setD((p) => ({ ...p, summary: r.summary || p.summary, parts: r.sections.map((s) => part(s)) }));
        appToast.success('articles.form.aiDone');
      },
      onError: (e) => appToast.fromError(e),
    });
  };
  const onAi = () => {
    if (d.title.trim().length < 5) return appToast.error(t('articles.form.aiNeedsTitle'));
    // Yozilgan matn ustidan so'ramay yozilmaydi.
    if (d.parts.some((p) => p.text.trim() || p.title.trim())) return setAsk('ai');
    writeWithAi();
  };

  const botText = !bot?.status
    ? botReady && t('articles.bot.hint', { count: audience.data?.bot ?? 0 })
    : bot.status === 'scheduled'
      ? t('articles.bot.scheduled', { date: bot.sendAt ? formatDateTime(bot.sendAt) : '' })
      : t(`articles.bot.${bot.status}`, { sent: bot.sent, total: bot.total });

  return (
    <div className="space-y-5 pb-28">
      <DetailHeader
        icon={BookOpen}
        back={{ to: '/articles', label: t('articles.title') }}
        title={existing ? existing.title : t('articles.new')}
        badges={
          existing ? (
            <DetailStatus tone={published ? 'success' : 'warning'}>{t(`articles.status.${existing.status}`)}</DetailStatus>
          ) : undefined
        }
        description={
          published
            ? t('articles.form.result', { views: existing.stats.views, requests: existing.stats.requests, orders: existing.stats.orders })
            : t('articles.form.hint')
        }
        actions={
          existing ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label={t('articles.form.more')}>
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {published ? (
                  <DropdownMenuItem onSelect={() => setAsk('draft')}>{t('articles.form.toDraft')}</DropdownMenuItem>
                ) : null}
                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setAsk('remove')}>
                  {t('articles.form.remove')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : undefined
        }
      />

      <DetailSection title={t('articles.form.startTitle')} description={t('articles.form.startHint')}>
        <div className="grid gap-5 md:grid-cols-[260px_minmax(0,1fr)]">
          <ImageUpload
            value={d.photo}
            onFileSelected={(f) => void upload(f, 0)}
            onRemove={() => set('photo', null)}
            isUploading={uploading === 0}
            hint={t('articles.form.coverHint')}
          />
          <div className="space-y-4">
            <Field label={t('articles.form.title')} htmlFor="art-title">
              <Input
                id="art-title"
                value={d.title}
                maxLength={120}
                placeholder={t('articles.form.titlePh')}
                onChange={(e) => set('title', e.target.value)}
              />
            </Field>
            <Field label={t('articles.form.summary')} htmlFor="art-summary">
              <Textarea
                id="art-summary"
                rows={2}
                value={d.summary}
                maxLength={300}
                placeholder={t('articles.form.summaryPh')}
                onChange={(e) => set('summary', e.target.value)}
              />
            </Field>
          </div>
        </div>
      </DetailSection>

      <DetailSection
        title={t('articles.form.textTitle')}
        description={t('articles.form.textHint')}
        action={
          aiOn ? (
            <Button variant="outline" onClick={onAi} disabled={busy}>
              {ai.isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {ai.isPending ? t('articles.form.aiWriting') : t('articles.form.ai')}
            </Button>
          ) : undefined
        }
      >
        <Parts
          parts={d.parts}
          uploading={uploading}
          disabled={ai.isPending}
          onChange={(parts) => set('parts', parts)}
          onPhoto={(file, key) => void upload(file, key)}
        />
      </DetailSection>

      {services.length > 0 ? (
        <DetailSection title={t('articles.form.serviceTitle')} description={t('articles.form.serviceHint')}>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-2.5" role="group" aria-label={t('articles.form.serviceTitle')}>
            {serviceGroups(services).map((s) => {
              const on = d.serviceId !== null && s.ids.includes(d.serviceId);
              return (
                <button
                  key={s.name}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set('serviceId', on ? null : s.ids[0])}
                  className={cn(
                    'flex max-w-full items-center gap-2.5 rounded-xl border px-2.5 py-2.5 text-left sm:gap-3 sm:px-3.5 text-sm font-medium outline-none transition focus-visible:ring-2 focus-visible:ring-ring',
                    on ? 'border-primary ring-1 ring-primary' : 'border-border hover:bg-muted/50',
                  )}
                >
                  <ServiceArt flat name={s.name} size={34} />
                  <span className="min-w-0">{s.name}</span>
                  {on ? <Check className="size-4 shrink-0 text-primary" aria-hidden /> : null}
                </button>
              );
            })}
          </div>
        </DetailSection>
      ) : null}

      <DetailSection
        icon={Send}
        tone="info"
        title={t('articles.bot.title')}
        description={botText || undefined}
        action={
          <Switch
            checked={botLocked || (d.sendToBot && botReady)}
            disabled={botLocked || !botReady}
            onCheckedChange={(v) => set('sendToBot', v)}
            aria-label={t('articles.bot.title')}
          />
        }
      >
        {!botReady && !botLocked ? (
          <InfoCallout tone="info">{t('articles.bot.notReady')}</InfoCallout>
        ) : d.sendToBot && !bot?.status ? (
          <InfoCallout tone="warning">{t('articles.bot.rules')}</InfoCallout>
        ) : null}
      </DetailSection>

      {published ? (
        dirty ? (
          <UnsavedChangesBar saving={busy} onCancel={() => setD(draftOf(existing))} onSave={() => submit('published')} />
        ) : null
      ) : (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => submit('draft')} disabled={busy}>
            {t('articles.form.saveDraft')}
          </Button>
          <Button onClick={() => submit('published')} disabled={busy}>
            {t('articles.form.publish')}
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={ask !== null}
        onOpenChange={(o) => !o && setAsk(null)}
        title={ask ? t(`articles.ask.${ask}`) : ''}
        description={ask ? t(`articles.ask.${ask}Text`) : ''}
        confirmLabel={ask ? t(`articles.ask.${ask}Yes`) : undefined}
        confirmVariant={ask === 'remove' ? 'destructive' : 'default'}
        isLoading={remove.isPending || save.isPending}
        onConfirm={() => {
          if (ask === 'ai') writeWithAi();
          else if (ask === 'draft') submit('draft');
          else if (existing)
            remove.mutate(existing.id, {
              onSuccess: () => {
                appToast.success('articles.form.removed');
                navigate('/articles');
              },
              onError: (e) => appToast.fromError(e),
            });
        }}
      />
    </div>
  );
}

/** Maqola qismlari: sarlavha, matn, rasm. Tartibi — tutqichdan surib yoki ↑ ↓ bilan. */
function Parts({
  parts,
  uploading,
  disabled,
  onChange,
  onPhoto,
}: {
  parts: Part[];
  uploading: number | null;
  disabled: boolean;
  onChange: (parts: Part[]) => void;
  onPhoto: (file: File, key: number) => void;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const patch = (key: number, p: Partial<Part>) => onChange(parts.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const move = (key: number, to: number) => {
    const from = parts.findIndex((x) => x.key === key);
    if (from < 0 || to < 0 || to >= parts.length || from === to) return;
    const next = [...parts];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };
  // Qo'shni qismning o'rtasidan o'tganda joy almashadi — sichqoncha va barmoqda bir xil.
  const onDrag = (e: PointerEvent, key: number) => {
    if (drag !== key) return;
    const rows = [...(box.current?.children ?? [])] as HTMLElement[];
    const i = parts.findIndex((x) => x.key === key);
    const mid = (n: number) => {
      const r = rows[n]?.getBoundingClientRect();
      return r ? r.top + r.height / 2 : null;
    };
    const up = mid(i - 1);
    const down = mid(i + 1);
    if (i > 0 && up !== null && e.clientY < up) move(key, i - 1);
    else if (i < parts.length - 1 && down !== null && e.clientY > down) move(key, i + 1);
  };

  return (
    <div className="space-y-3">
      <div ref={box} className="space-y-3">
        {parts.map((p, i) => (
          <div
            key={p.key}
            className={cn(
              'flex flex-wrap gap-x-3 gap-y-2.5 rounded-xl border border-border bg-card p-3 sm:flex-nowrap sm:p-4',
              drag === p.key && 'shadow-(--shadow-float) ring-1 ring-primary/50',
            )}
          >
            <button
              type="button"
              className="order-1 flex size-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
              aria-label={t('articles.form.movePart', { n: i + 1 })}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrag(p.key);
              }}
              onPointerMove={(e) => onDrag(e, p.key)}
              onPointerUp={() => setDrag(null)}
              onPointerCancel={() => setDrag(null)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                e.preventDefault();
                move(p.key, e.key === 'ArrowUp' ? i - 1 : i + 1);
              }}
            >
              <GripVertical className="size-4" />
            </button>
            <div className="order-3 min-w-0 basis-full space-y-2.5 sm:order-2 sm:flex-1 sm:basis-0">
              <Input
                value={p.title}
                maxLength={120}
                className="font-semibold"
                placeholder={t('articles.form.partTitlePh')}
                aria-label={t('articles.form.partTitle', { n: i + 1 })}
                disabled={disabled}
                onChange={(e) => patch(p.key, { title: e.target.value })}
              />
              <Textarea
                rows={3}
                value={p.text}
                maxLength={2000}
                placeholder={t('articles.form.partTextPh')}
                aria-label={t('articles.form.partText', { n: i + 1 })}
                disabled={disabled}
                onChange={(e) => patch(p.key, { text: e.target.value })}
              />
            </div>
            <PartPhoto
              photo={p.photo}
              busy={uploading === p.key}
              onFile={(f) => onPhoto(f, p.key)}
              onRemove={() => patch(p.key, { photo: null })}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="order-2 ml-auto shrink-0 text-muted-foreground sm:order-4 sm:ml-0"
              aria-label={t('articles.form.removePart', { n: i + 1 })}
              disabled={parts.length === 1}
              onClick={() => onChange(parts.filter((x) => x.key !== p.key))}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
      </div>
      {parts.length < MAX_PARTS ? (
        <Button type="button" variant="outline" disabled={disabled} onClick={() => onChange([...parts, part()])}>
          <Plus className="size-4" />
          {t('articles.form.addPart')}
        </Button>
      ) : null}
    </div>
  );
}

/** Qism rasmi — kichik katak (`ImageUpload` ning keng maydoni qatorni ikki baravar cho'zardi). */
function PartPhoto({
  photo,
  busy,
  onFile,
  onRemove,
}: {
  photo: string | null;
  busy: boolean;
  onFile: (f: File) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const src = mediaUrl(photo);
  return (
    <div className="relative order-4 h-28 w-full shrink-0 sm:order-3 sm:w-36">
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f?.type.startsWith('image/')) onFile(f);
          e.target.value = '';
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        aria-label={src ? t('common.imageUpload.replace') : t('articles.form.partPhoto')}
        className={cn(
          'flex size-full flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl text-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring',
          src ? '' : 'border border-dashed border-border hover:bg-muted/50',
        )}
      >
        {busy ? (
          <Loader2 className="size-5 animate-spin" />
        ) : src ? (
          <img src={src} alt="" className="size-full object-cover" />
        ) : (
          <>
            <ImagePlus className="size-5" aria-hidden />
            {t('articles.form.partPhoto')}
          </>
        )}
      </button>
      {src && !busy ? (
        <Button
          type="button"
          size="icon"
          variant="secondary"
          className="absolute right-1.5 top-1.5 size-8 shadow"
          aria-label={t('common.imageUpload.remove')}
          onClick={onRemove}
        >
          <Trash2 className="size-3.5" />
        </Button>
      ) : null}
    </div>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}
