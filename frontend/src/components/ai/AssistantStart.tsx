import {
  AlarmClock,
  ArrowUpRight,
  Briefcase,
  ChartColumn,
  CircleHelp,
  Factory,
  FileQuestion,
  Search,
  SquareCheckBig,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { getAssistantStarters, type AssistantStarterKind } from '@/lib/assistant-examples';
import type { UserRole } from '@/stores/auth-store';
import { AssistantRobot } from './AssistantRobot';

const KIND_ICON: Record<AssistantStarterKind, LucideIcon> = {
  analyse: ChartColumn,
  status: Factory,
  cash: Wallet,
  find: Search,
  act: SquareCheckBig,
  remind: AlarmClock,
  myWork: Briefcase,
  myPay: Wallet,
  page: FileQuestion,
  role: UserRound,
};

type Props = {
  role: UserRole | undefined;
  name: string | undefined;
  onPick: (prompt: string) => void;
  onHelp: () => void;
};

/**
 * Bo'sh chat: robot, salomlashuv va AI qila oladigan ish turlari. Ovozli suhbat
 * bu yerda taklif qilinmaydi — u qo'shimcha, tugmasi yozish maydonida
 * (egasi, 2026-12-24). Sarlavhada vaqt so'zi yo'q: chat kuniga ko'p marta ochiladi.
 */
export function AssistantStart({ role, name, onPick, onHelp }: Props) {
  const { t } = useTranslation();
  const firstName = name?.trim().split(/\s+/)[0];
  return (
    <div className="flex min-h-full flex-col items-center justify-center text-center">
      {/* Balandligi ekranga qarab: past ekranda to'rtta ish va yordam tugmasi sig'sin. */}
      <AssistantRobot className="h-[clamp(4.5rem,calc(26dvh-6.5rem),9rem)]" />
      <h2 className="mt-3 text-balance text-xl font-bold leading-tight tracking-tight text-foreground sm:text-2xl">
        {firstName
          ? t('assistant.start.title', { name: firstName })
          : t('assistant.start.titleNoName')}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{t('assistant.start.text')}</p>
      <div className="mt-4 flex w-full flex-col gap-2">
        {getAssistantStarters(role).map(({ kind, example }) => {
          const Icon = KIND_ICON[kind];
          const ask = t(
            `assistant.help.examples.${example}.ask` as 'assistant.help.examples.pageHow.ask',
          );
          return (
            <button
              key={kind}
              type="button"
              onClick={() => onPick(ask)}
              className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                <Icon className="size-4.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold leading-snug text-foreground">
                  {t(`assistant.start.kinds.${kind}` as 'assistant.start.kinds.find')}
                </span>
                <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
                  {ask}
                </span>
              </span>
              <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
          );
        })}
      </div>
      <Button type="button" variant="ghost" size="sm" className="mt-3" onClick={onHelp}>
        <CircleHelp />
        {t('assistant.help.open')}
      </Button>
    </div>
  );
}
