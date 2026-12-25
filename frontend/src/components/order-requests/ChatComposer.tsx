import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  Loader2,
  Lock,
  Plus,
  Send,
  Settings2,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { ChannelIcon } from '@/components/order-requests/ChannelIcon';
import { QuickRepliesDialog } from '@/components/order-requests/QuickRepliesDialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Textarea } from '@/components/ui/textarea';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { cn } from '@/lib/utils';
import {
  useQuickReplies,
  useQuickReplyVars,
  type AiDraft,
  type QuickReply,
} from '@/modules/order-requests';
import type { ChatChannel } from '@/modules/order-requests/utils/conversation';
import {
  customerLang,
  fillQuickReply,
  searchQuickReplies,
  sortByUse,
} from '@/modules/order-requests/utils/quick-replies';
import { useAuthStore } from '@/stores/auth-store';

/** Shu brauzerda qaysi tez javob necha marta ishlatilgan — tartib uchun. */
const USES_KEY = 'cleanet-quick-reply-uses';
function readUses(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(USES_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}
function bumpUse(id: string) {
  try {
    const uses = readUses();
    uses[id] = (uses[id] ?? 0) + 1;
    localStorage.setItem(USES_KEY, JSON.stringify(uses));
  } catch {
    /* brauzer xotirasi yopiq — tartib asl holicha qoladi */
  }
}

const C = 'orderRequests.inbox.compose';

/**
 * Murojaatdagi BITTA yozish qatori (egasi tasdiqlagan maket, 2026-12-25):
 * «+», kanal, matn, yuborish. Kanal maydonning ichida — javob qayerga ketishi
 * yozayotganda ko'rinib turadi. Kam ishlatiladigani (tez javob, AI matni,
 * ichki izoh) «+» ostida: ilgari tablar, chiplar va tugmalar to'rt qator
 * olib, telefonda yozishmaning o'ziga joy qolmasdi.
 */
export function ChatComposer({
  channel,
  channels,
  onChannel,
  note,
  onNote,
  loading = false,
  text,
  onText,
  onSubmit,
  busy,
  quick,
  aiDraft,
  onResumeAi,
}: {
  /** Javob ketadigan kanal; `null` — hech qayerga yozib bo'lmaydi, faqat izoh. */
  channel: ChatChannel | null;
  /** Odamning kanallari: `closed` — nega yozib bo'lmasligi. */
  channels: { key: ChatChannel; closed: string | null }[];
  onChannel: (c: ChatChannel) => void;
  /** Ichki izoh yozilmoqda (mijozga ketmaydi). */
  note: boolean;
  onNote: (on: boolean) => void;
  /** Yozishma hali yuklanmoqda. */
  loading?: boolean;
  text: string;
  onText: (v: string) => void;
  onSubmit: () => void;
  busy: boolean;
  /** Tez javob matni mijoz ismi va tili bilan to'ladi. */
  quick: { name: string | null; lastCustomerText: string | null };
  /** «AI javob yozsin»: matn maydonga tushadi, operator tuzatib o'zi yuboradi. */
  aiDraft?: () => Promise<AiDraft>;
  /** Suhbatni AI'ga qaytarish — operator olib borayotgan bo'lsa. */
  onResumeAi?: () => void;
}) {
  const { t } = useTranslation();
  const role = useAuthStore((st) => st.user?.role);
  const canManageQuick = role === 'company_admin' || role === 'manager';
  const { data: quickAll } = useQuickReplies();
  const { data: vars } = useQuickReplyVars();
  const [uses, setUses] = useState(readUses);
  // `''` — sozlash oynasi, matn — shu matnni tez javob qilib saqlash.
  const [quickDialog, setQuickDialog] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);
  // AI yozgan matn o'zgarmaguncha — «tekshiring» eslatmasi turadi.
  const [drafted, setDrafted] = useState<string | null>(null);
  // «[vaqtni yozing]» to'ldirilmay mijozga ketib qolmasin.
  const blankLeft = !note && drafted != null && /\[[^\]\n]{2,60}\]/.test(text);
  const wide = useMediaQuery('(min-width: 640px)');
  const field = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(text);
  useEffect(() => {
    latest.current = text;
    // Maydon matn bilan o'sadi: bir qatordan boshlanadi, ko'pi bilan olti.
    const el = field.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 148)}px`;
  }, [text, note]);

  const writeDraft = async () => {
    if (!aiDraft) return;
    setDrafting(true);
    try {
      const r = await aiDraft();
      if (r.text == null) {
        appToast.error(t(`orderRequests.aiDraft.reason.${r.reason ?? 'failed'}`));
        return;
      }
      // Kutish paytida operator o'zi yoza boshlagan bo'lsa — ustidan yozilmaydi.
      if (latest.current.trim()) return;
      onText(r.text);
      setDrafted(r.text);
    } catch (err) {
      appToast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setDrafting(false);
    }
  };

  const items = note || !channel ? [] : sortByUse(quickAll ?? [], uses);
  const slash = !note && !!channel && text.startsWith('/');
  const matches = slash ? searchQuickReplies(items, text.slice(1)) : [];
  const pick = (q: QuickReply) => {
    onText(
      fillQuickReply(q, { lang: customerLang(quick.lastCustomerText), name: quick.name, vars }),
    );
    bumpUse(q.id);
    setUses(readUses());
    field.current?.focus();
  };
  const focusSoon = () => setTimeout(() => field.current?.focus(), 50);
  const canSend = !!text.trim() && !busy && !slash && !blankLeft && (note || (!!channel && !loading));

  return (
    <div className="grid gap-1.5">
      {blankLeft || (!note && drafted != null && drafted === text) ? (
        <p className="px-1 text-xs text-muted-foreground">
          {t(blankLeft ? 'orderRequests.aiDraft.fill' : 'orderRequests.aiDraft.check')}
        </p>
      ) : null}
      <div className="flex items-end gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="size-11 shrink-0"
              aria-label={t(`${C}.plus`)}
              disabled={drafting}
            >
              {drafting ? <Loader2 className="size-5 animate-spin" /> : <Plus className="size-5" />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top" className="w-64">
            {aiDraft && !note ? (
              <DropdownMenuItem
                className="min-h-10"
                disabled={!!text.trim()}
                onSelect={() => void writeDraft()}
              >
                <Sparkles className="size-4 text-primary" />
                {t('orderRequests.aiDraft.write')}
              </DropdownMenuItem>
            ) : null}
            {channel && !note && items.length ? (
              <DropdownMenuItem
                className="min-h-10"
                onSelect={() => {
                  onText('/');
                  focusSoon();
                }}
              >
                <Zap className="size-4" />
                {t('orderRequests.inbox.quickReplies')}
              </DropdownMenuItem>
            ) : null}
            {channel ? (
              <DropdownMenuItem
                className="min-h-10"
                onSelect={() => {
                  onNote(!note);
                  focusSoon();
                }}
              >
                <Lock className="size-4" />
                {t(note ? `${C}.backToReply` : `${C}.writeNote`)}
              </DropdownMenuItem>
            ) : null}
            {onResumeAi ? (
              <DropdownMenuItem className="min-h-10" onSelect={onResumeAi}>
                <Sparkles className="size-4" />
                {t('orderRequests.instagram.resumeAi')}
              </DropdownMenuItem>
            ) : null}
            {canManageQuick ? (
              <>
                <DropdownMenuSeparator />
                {text.trim() && !note && !slash ? (
                  <DropdownMenuItem className="min-h-10" onSelect={() => setQuickDialog(text)}>
                    <BookmarkPlus className="size-4" />
                    {t('orderRequests.inbox.quick.saveAs')}
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem className="min-h-10" onSelect={() => setQuickDialog('')}>
                  <Settings2 className="size-4" />
                  {t(`${C}.manageQuick`)}
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>

        <div
          className={cn(
            'relative flex min-w-0 flex-1 items-end rounded-md border bg-card focus-within:ring-2 focus-within:ring-ring',
            note
              ? 'border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10'
              : 'border-input',
          )}
        >
          {slash ? (
            <div className="absolute inset-x-0 bottom-full z-10 mb-1.5 max-h-60 overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-lg">
              {matches.length ? (
                matches.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => pick(q)}
                    className="block min-h-11 w-full rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-muted"
                  >
                    <span className="font-medium">{q.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{q.text}</span>
                  </button>
                ))
              ) : (
                <p className="px-2.5 py-1.5 text-xs text-muted-foreground">
                  {t('orderRequests.inbox.quick.notFound')}
                </p>
              )}
            </div>
          ) : null}

          {note ? (
            <span className="flex h-11 shrink-0 items-center gap-1.5 pl-3 text-sm font-medium text-amber-900 dark:text-amber-200">
              <Lock className="size-4" />
              <span className="max-sm:sr-only">{t('orderRequests.inbox.mode.note')}</span>
            </span>
          ) : channel ? (
            <ChannelSelect channel={channel} channels={channels} onChannel={onChannel} />
          ) : null}

          <Textarea
            ref={field}
            rows={1}
            value={text}
            maxLength={note ? 2000 : channel === 'instagram' ? 900 : 3500}
            onChange={(e) => onText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                // «/narx» + Enter — birinchi topilgan tez javob, yuborilmaydi.
                if (slash) {
                  if (matches[0]) pick(matches[0]);
                  return;
                }
                if (canSend) onSubmit();
              }
              if (e.key === 'Escape' && slash) onText('');
            }}
            aria-label={t(note ? 'orderRequests.inbox.mode.note' : 'orderRequests.inbox.mode.reply')}
            placeholder={
              note
                ? t(wide ? `${C}.notePlaceholder` : 'orderRequests.inbox.mode.note')
                : !channel
                  ? ''
                  : // Keng joyda kanal nomi yonida yozilgan — takrorlanmaydi.
                    t(wide ? 'orderRequests.instagram.placeholder' : `${C}.to.${channel}`)
            }
            className="min-h-11 min-w-0 flex-1 resize-none border-0 bg-transparent px-2.5 py-2.5 leading-6 shadow-none placeholder:whitespace-nowrap focus-visible:bg-transparent focus-visible:ring-0 dark:bg-transparent dark:focus-visible:bg-transparent"
          />
          {note && channel ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-11 shrink-0"
              aria-label={t(`${C}.backToReply`)}
              onClick={() => onNote(false)}
            >
              <X className="size-4" />
            </Button>
          ) : null}
        </div>

        <Button
          size="icon"
          className="size-11 shrink-0"
          onClick={onSubmit}
          disabled={!canSend}
          aria-label={t(note ? 'orderRequests.inbox.saveNote' : 'orderRequests.instagram.send')}
        >
          {busy ? (
            <Loader2 className="size-5 animate-spin" />
          ) : note ? (
            <Check className="size-5" />
          ) : (
            <Send className="size-5" />
          )}
        </Button>
      </div>
      {quickDialog != null ? (
        <QuickRepliesDialog
          draft={quickDialog || undefined}
          onClose={() => setQuickDialog(null)}
        />
      ) : null}
    </div>
  );
}

/** Javob qayerga ketadi. Bitta kanal bo'lsa — faqat belgisi, tanlov yo'q. */
function ChannelSelect({
  channel,
  channels,
  onChannel,
}: {
  channel: ChatChannel;
  channels: { key: ChatChannel; closed: string | null }[];
  onChannel: (c: ChatChannel) => void;
}) {
  const { t } = useTranslation();
  const name = t(`orderRequests.inbox.channel.${channel}`);
  const face = (
    <>
      <ChannelIcon channel={channel} className="size-4 shrink-0" />
      <span className="max-sm:sr-only">{name}</span>
    </>
  );
  const box = 'flex h-11 shrink-0 items-center gap-1.5 pl-3 text-sm font-medium';
  const line = <span aria-hidden className="ml-1.5 h-5 w-px bg-border" />;
  if (channels.length < 2)
    return (
      <span className={box}>
        {face}
        {line}
      </span>
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(box, 'rounded-l-md outline-none focus-visible:ring-2 focus-visible:ring-ring')}
        aria-label={`${t(`${C}.channelLabel`)}: ${name}`}
      >
        {face}
        <ChevronDown className="size-3.5 text-muted-foreground" />
        {line}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-64">
        <DropdownMenuLabel>{t(`${C}.channelLabel`)}</DropdownMenuLabel>
        {channels.map((c) => (
          <DropdownMenuItem
            key={c.key}
            className="min-h-10"
            disabled={!!c.closed}
            onSelect={() => onChannel(c.key)}
          >
            <ChannelIcon channel={c.key} className="size-4 shrink-0" />
            <span className="min-w-0 flex-1">
              {t(`orderRequests.inbox.channel.${c.key}`)}
              {c.closed ? <span className="block text-xs">{c.closed}</span> : null}
            </span>
            {c.key === channel ? <Check className="size-4" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
