import { useMemo, useState } from 'react';
import {
  BookOpen,
  Bot,
  Database,
  EyeOff,
  Lock,
  Search,
  Sparkles,
  TextCursorInput,
  Wallet,
  X,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import {
  getAssistantCapabilities,
  getAssistantExampleGroups,
  type AssistantCapabilityId,
  type AssistantExampleGroupId,
  type AssistantExampleId,
} from '@/lib/assistant-examples';
import type { UserRole } from '@/stores/auth-store';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: UserRole | undefined;
  onSelectPrompt: (text: string) => void;
};

const CAPABILITY_META: Record<
  AssistantCapabilityId,
  { icon: typeof BookOpen; tint: string }
> = {
  explain: {
    icon: BookOpen,
    tint: 'bg-primary/20 text-primary',
  },
  live: {
    icon: Wallet,
    tint: 'bg-sky-400/20 text-sky-100',
  },
  lookup: {
    icon: Search,
    tint: 'bg-amber-400/20 text-amber-100',
  },
};

export function AiAssistantHelpPanel({
  open,
  onOpenChange,
  role,
  onSelectPrompt,
}: Props) {
  const { t } = useTranslation();
  const groups = useMemo(() => getAssistantExampleGroups(role), [role]);
  const visibleGroups = useMemo(
    () => groups.filter((g) => g.examples.length > 0),
    [groups],
  );
  const firstGroup = visibleGroups[0]?.group ?? 'guide';
  const [tab, setTab] = useState<string>(firstGroup);

  // Panel qayta ochilganda birinchi bo‘limga qaytadi (effekt emas —
  // render paytida moslash, ortiqcha qayta render bo‘lmaydi).
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setTab(firstGroup);
  }

  const activeTab = visibleGroups.some((g) => g.group === tab)
    ? tab
    : firstGroup;

  const ask = (id: AssistantExampleId) =>
    t(`assistant.help.examples.${id}.ask` as 'assistant.help.examples.pageHow.ask');
  const hint = (id: AssistantExampleId) =>
    t(`assistant.help.examples.${id}.hint` as 'assistant.help.examples.pageHow.hint');
  const groupTitle = (id: AssistantExampleGroupId) =>
    t(`assistant.help.groups.${id}` as 'assistant.help.groups.guide');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-2xl lg:max-w-3xl"
      >
        <header className="relative shrink-0 overflow-hidden bg-linear-to-br from-[#002a30] to-[#0a7a32] px-5 pb-5 pt-5 text-white sm:px-6 sm:pt-6">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 70% 80% at 92% -10%, rgb(20 211 75 / 0.32), transparent 55%), radial-gradient(ellipse 50% 40% at 0% 100%, rgb(20 211 75 / 0.12), transparent 50%)',
            }}
          />
          <div className="relative flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div className="mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/25">
                <Bot className="size-5" />
              </div>
              <div className="min-w-0">
                <p className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium tracking-wide text-primary">
                  <Sparkles className="size-3" />
                  {t('assistant.help.eyebrow')}
                </p>
                <DialogTitle className="text-left text-xl font-semibold tracking-tight text-white sm:text-2xl">
                  {t('assistant.help.title')}
                </DialogTitle>
                <DialogDescription className="mt-1.5 max-w-xl text-left text-sm leading-relaxed text-white/70">
                  {t('assistant.help.lead')}
                </DialogDescription>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="shrink-0 rounded-lg p-1.5 text-white/70 transition hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
              aria-label={t('assistant.close')}
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="relative mt-5 grid gap-2 sm:grid-cols-3">
            {getAssistantCapabilities().map((id, index) => {
              const meta = CAPABILITY_META[id];
              const Icon = meta.icon;
              return (
                <article
                  key={id}
                  className="rounded-xl border border-white/12 bg-white/10 px-3.5 py-3 backdrop-blur-sm"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'flex size-8 items-center justify-center rounded-lg',
                        meta.tint,
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-white/40">
                      0{index + 1}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold leading-snug text-white">
                    {t(
                      `assistant.help.capabilities.${id}.title` as 'assistant.help.capabilities.explain.title',
                    )}
                  </h3>
                  <p className="mt-1 text-[12px] leading-relaxed text-white/60">
                    {t(
                      `assistant.help.capabilities.${id}.body` as 'assistant.help.capabilities.explain.body',
                    )}
                  </p>
                </article>
              );
            })}
          </div>
        </header>

        <DialogBody className="space-y-3.5 bg-card px-5 py-4 sm:px-6">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {t('assistant.help.examplesTitle')}
            </h3>
            <p className="text-xs text-muted-foreground">
              {t('assistant.help.examplesHint')}
            </p>
          </div>

          {visibleGroups.length > 0 && (
            <Tabs value={activeTab} onValueChange={setTab}>
              <TabsList className="h-auto flex-wrap rounded-xl bg-muted/80 p-1">
                {visibleGroups.map(({ group }) => (
                  <TabsTrigger
                    key={group}
                    value={group}
                    className="min-h-8 rounded-lg px-2.5 py-1.5 text-xs data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm"
                  >
                    {groupTitle(group)}
                  </TabsTrigger>
                ))}
              </TabsList>

              {visibleGroups.map(({ group, examples }) => (
                <TabsContent key={group} value={group} className="mt-3 space-y-2">
                  {examples.map((ex, index) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => onSelectPrompt(ask(ex.id))}
                      className="group flex w-full items-start gap-3 rounded-xl border border-border/80 bg-background px-3 py-3 text-left shadow-(--shadow-card) transition hover:-translate-y-px hover:border-primary/35 hover:bg-accent/35"
                    >
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted font-mono text-[11px] font-semibold tabular-nums text-muted-foreground group-hover:bg-primary/15 group-hover:text-primary">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium leading-snug text-foreground">
                          {ask(ex.id)}
                        </span>
                        <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                          {hint(ex.id)}
                        </span>
                      </span>
                      <span className="mt-0.5 inline-flex shrink-0 items-center gap-0.5 rounded-full bg-primary/12 px-2 py-1 text-[11px] font-semibold text-primary opacity-90 group-hover:bg-primary group-hover:text-primary-foreground">
                        {t('assistant.help.askCta')}
                        <TextCursorInput className="size-3.5" />
                      </span>
                    </button>
                  ))}
                </TabsContent>
              ))}
            </Tabs>
          )}
        </DialogBody>

        <footer className="shrink-0 border-t border-border bg-muted/30 px-5 py-3 sm:px-6">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {t('assistant.help.limitsTitle')}
          </p>
          <ul className="grid gap-2 sm:grid-cols-3">
            <li className="flex gap-2 rounded-lg bg-background/80 px-2.5 py-2 text-[11px] leading-snug text-muted-foreground">
              <Lock className="mt-0.5 size-3.5 shrink-0 text-primary" />
              {t('assistant.help.limits.noActions')}
            </li>
            <li className="flex gap-2 rounded-lg bg-background/80 px-2.5 py-2 text-[11px] leading-snug text-muted-foreground">
              <EyeOff className="mt-0.5 size-3.5 shrink-0 text-primary" />
              {t('assistant.help.limits.phoneMasked')}
            </li>
            <li className="flex gap-2 rounded-lg bg-background/80 px-2.5 py-2 text-[11px] leading-snug text-muted-foreground">
              <Database className="mt-0.5 size-3.5 shrink-0 text-primary" />
              {t('assistant.help.limits.numbersFromErp')}
            </li>
          </ul>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
