import { AudioLines, MessagesSquare, Search, Workflow } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { SectionHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  type AiSideTaskView,
  type AiTaskChoice,
  type PlatformSettingsView,
  useUpdatePlatformSettings,
} from '@/modules/platform-settings';

/** Provayder — brend nomi, tarjima qilinmaydi. */
const PROVIDER_NAMES: Record<string, string> = {
  gemini: 'Gemini',
  anthropic: 'Claude',
  deepinfra: 'DeepInfra',
};

/**
 * «AI ishlari» — suhbat, qidiruv va ovoz: har biri o'z provayderi bilan.
 * Hamma model hamma ishni qila olmaydi (Claude'da embedding ham, audio ham
 * yo'q), shuning uchun tanlov ochiq va har ish yonida ishlayaptimi yoki
 * nega o'chiqligi yoziladi. Kalit yo'q bo'lsa boshqasiga jim o'tilmaydi.
 */
export function PlatformAiTasksCard({
  settings,
}: {
  settings: PlatformSettingsView;
}) {
  const { t } = useTranslation();
  const update = useUpdatePlatformSettings();
  const tasks = settings.aiTasks;

  const server = {
    embedProvider: tasks.embed.provider,
    embedModel: tasks.embed.savedModel ?? '',
    speechProvider: tasks.speech.provider,
    speechModel: tasks.speech.savedModel ?? '',
  };
  const { value: form, patch, reset } = useServerDraft(server);
  const dirty = form !== server;

  const keyReady: Record<string, boolean> = {
    gemini: settings.geminiApiKeyConfigured,
    anthropic: settings.anthropicApiKeyConfigured,
    deepinfra: settings.deepinfraApiKeyConfigured,
  };

  const handleSave = async () => {
    await update.mutateAsync({
      aiEmbedProvider: form.embedProvider,
      aiEmbedModel: form.embedModel.trim() || null,
      aiSpeechProvider: form.speechProvider,
      aiSpeechModel: form.speechModel.trim() || null,
    });
    reset();
  };

  return (
    <Card>
      <SectionHeader
        icon={Workflow}
        title={t('settings.platform.aiTasks.title')}
        description={t('settings.platform.aiTasks.description')}
      />
      <CardContent className="space-y-0 p-0">
        {/* Suhbat — provayder yuqoridagi «Ulanish» kartasida tanlanadi. */}
        <TaskRow
          icon={MessagesSquare}
          title={t('settings.platform.aiTasks.chat')}
          hint={t('settings.platform.aiTasks.chatHint')}
          status={
            <StatusBadge
              ready={tasks.chat.ready}
              label={
                tasks.chat.ready
                  ? `${PROVIDER_NAMES[tasks.chat.provider]} · ${tasks.chat.model}`
                  : t('settings.platform.aiTasks.noKey', {
                      provider: PROVIDER_NAMES[tasks.chat.provider],
                    })
              }
            />
          }
        />
        <SideTaskRow
          icon={Search}
          title={t('settings.platform.aiTasks.embed')}
          hint={t('settings.platform.aiTasks.embedHint')}
          offHint={t('settings.platform.aiTasks.embedOff')}
          view={tasks.embed}
          choice={form.embedProvider}
          model={form.embedModel}
          keyReady={keyReady}
          onChoice={(embedProvider) => patch({ embedProvider })}
          onModel={(embedModel) => patch({ embedModel })}
          dirty={dirty}
        />
        <SideTaskRow
          icon={AudioLines}
          title={t('settings.platform.aiTasks.speech')}
          hint={t('settings.platform.aiTasks.speechHint')}
          offHint={t('settings.platform.aiTasks.speechOff')}
          view={tasks.speech}
          choice={form.speechProvider}
          model={form.speechModel}
          keyReady={keyReady}
          onChoice={(speechProvider) => patch({ speechProvider })}
          onModel={(speechModel) => patch({ speechModel })}
          dirty={dirty}
        />
        <div className="flex flex-wrap items-center gap-3 border-t border-border/70 px-5 py-4">
          <Button
            type="button"
            disabled={update.isPending || !dirty}
            onClick={() => void handleSave()}
          >
            {update.isPending
              ? t('common.actions.saving')
              : t('common.actions.save')}
          </Button>
          {dirty && (
            <button
              type="button"
              className="text-sm text-muted-foreground underline-offset-2 hover:underline"
              onClick={() => reset()}
            >
              {t('common.actions.cancel')}
            </button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** Qidiruv / ovoz qatori: provayder tanlovi, model va holat. */
function SideTaskRow({
  icon,
  title,
  hint,
  offHint,
  view,
  choice,
  model,
  keyReady,
  onChoice,
  onModel,
  dirty,
}: {
  icon: typeof Search;
  title: string;
  hint: string;
  offHint: string;
  view: AiSideTaskView;
  choice: AiTaskChoice;
  model: string;
  keyReady: Record<string, boolean>;
  onChoice: (next: AiTaskChoice) => void;
  onModel: (next: string) => void;
  dirty: boolean;
}) {
  const { t } = useTranslation();
  const off = choice === 'off';
  const missingKey = !off && !keyReady[choice];
  const status = off ? (
    <StatusBadge ready={false} label={t('settings.platform.aiTasks.off')} />
  ) : missingKey ? (
    <StatusBadge
      ready={false}
      label={t('settings.platform.aiTasks.noKey', {
        provider: PROVIDER_NAMES[choice],
      })}
    />
  ) : (
    <StatusBadge
      ready
      label={
        // Saqlanmagan tanlovda server modeli eskirgan — faqat provayder.
        dirty
          ? PROVIDER_NAMES[choice]
          : `${PROVIDER_NAMES[choice]} · ${view.model ?? ''}`
      }
    />
  );
  return (
    <TaskRow icon={icon} title={title} hint={hint} status={status}>
      <div className="grid gap-3 sm:grid-cols-[220px_minmax(0,1fr)]">
        <Select
          value={choice}
          onValueChange={(v) => onChoice(v as AiTaskChoice)}
        >
          <SelectTrigger aria-label={title}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {view.providers.map((p) => (
              <SelectItem key={p} value={p}>
                {PROVIDER_NAMES[p]}
                {!keyReady[p]
                  ? ` — ${t('settings.platform.aiTasks.keyMissing')}`
                  : ''}
              </SelectItem>
            ))}
            <SelectItem value="off">
              {t('settings.platform.aiTasks.off')}
            </SelectItem>
          </SelectContent>
        </Select>
        {!off && (
          <Input
            aria-label={t('settings.platform.aiTasks.model')}
            placeholder={
              view.provider === choice && view.model
                ? view.model
                : t('settings.platform.aiTasks.modelDefault')
            }
            value={model}
            onChange={(e) => onModel(e.target.value)}
            autoComplete="off"
          />
        )}
      </div>
      {(off || missingKey) && (
        <p className="text-xs text-muted-foreground">{offHint}</p>
      )}
    </TaskRow>
  );
}

function TaskRow({
  icon: Icon,
  title,
  hint,
  status,
  children,
}: {
  icon: typeof Search;
  title: string;
  hint: string;
  status: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-3 border-t border-border/70 px-5 py-4 first:border-t-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <Icon className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">{title}</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {hint}
            </p>
          </div>
        </div>
        {status}
      </div>
      {children && <div className="space-y-2 sm:pl-11">{children}</div>}
    </div>
  );
}

function StatusBadge({ ready, label }: { ready: boolean; label: string }) {
  return (
    <Badge
      variant={ready ? 'success' : 'muted'}
      className="max-w-full truncate"
    >
      {label}
    </Badge>
  );
}
