import { useState } from 'react';
import { Bot, CircleX, ExternalLink, RefreshCw, Unplug } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { ConfirmDialog, SectionHeader } from '@/components/common';
import { FormInput } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  useDisconnectCustomerBot,
  useReconnectCustomerBot,
  type CompanySettingsFormData,
} from '@/modules/auth';
import { cn } from '@/lib/utils';
import {
  botConnection,
  type BotProblem,
  type CustomerBotCompanyInfo,
} from './customer-bot-connection';

const K = 'settings.company.customerBot';

/**
 * «Ulanish» — bitta karta. Bot holati faqat tepadagi qatorda: ilgari shu
 * yerda ham besh xil belgi bilan takrorlanar, xato paytida «Yoqilgan» va
 * «Xato bor» yonma-yon turardi.
 */
export function CustomerBotConnection({
  form,
  companyInfo,
}: {
  form: UseFormReturn<CompanySettingsFormData>;
  companyInfo?: CustomerBotCompanyInfo | null;
}) {
  const { status, problem } = botConnection(companyInfo);
  return status === 'off' ? (
    <ConnectSteps />
  ) : (
    <ConnectedBot
      problem={problem}
      tokenHint={companyInfo?.telegramBotTokenHint ?? null}
      unsaved={form.formState.isDirty}
    />
  );
}

function Credentials({ tokenHint, className }: { tokenHint?: string | null; className?: string }) {
  const { t } = useTranslation();
  return (
    <div className={cn('grid gap-4', className)}>
      <FormInput<CompanySettingsFormData>
        name="telegramBotUsername"
        label={t(`${K}.connect.username`)}
        placeholder={t(`${K}.connect.usernamePh`)}
        autoComplete="off"
      />
      <FormInput<CompanySettingsFormData>
        name="telegramBotToken"
        type="password"
        label={t(`${K}.connect.token`)}
        placeholder={tokenHint ?? t(`${K}.connect.tokenPh`)}
        hint={tokenHint ? t(`${K}.connect.tokenHint`) : undefined}
        autoComplete="off"
      />
    </div>
  );
}

function ConnectSteps() {
  const { t } = useTranslation();
  return (
    <Card>
      <SectionHeader
        icon={Bot}
        title={t(`${K}.connect.newTitle`)}
        description={t(`${K}.connect.newDescription`)}
      />
      <CardContent>
        <ol className="space-y-6">
          <Step n={1} title={t(`${K}.connect.step1`)} text={t(`${K}.connect.step1Text`)}>
            <Button type="button" variant="outline" size="sm" asChild>
              <a href="https://t.me/BotFather" target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" />
                {t(`${K}.connect.openBotFather`)}
              </a>
            </Button>
          </Step>
          <Step n={2} title={t(`${K}.connect.step2`)} text={t(`${K}.connect.step2Text`)}>
            <Credentials className="items-start md:grid-cols-2" />
          </Step>
          <Step n={3} title={t(`${K}.connect.step3`)} text={t(`${K}.connect.step3Text`)} />
        </ol>
      </CardContent>
    </Card>
  );
}

function Step({
  n,
  title,
  text,
  children,
}: {
  n: number;
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-sm text-muted-foreground">{text}</p>
        {children ? <div className="mt-3">{children}</div> : null}
      </div>
    </li>
  );
}

function ConnectedBot({
  problem,
  tokenHint,
  unsaved,
}: {
  problem: BotProblem | null;
  tokenHint: string | null;
  /** Bu amallar formani qayta yuklaydi — yozilayotgan matn yo'qolmasin. */
  unsaved: boolean;
}) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const disconnect = useDisconnectCustomerBot();
  const reconnect = useReconnectCustomerBot();
  return (
    <Card>
      <SectionHeader
        icon={Bot}
        title={t(`${K}.connect.title`)}
        description={t(`${K}.connect.description`)}
      />
      <CardContent className="space-y-5">
        {problem ? (
          <div
            role="alert"
            className="flex gap-3 rounded-lg bg-red-500/10 p-4 text-sm text-red-900 dark:text-red-200"
          >
            <CircleX className="mt-0.5 size-[18px] shrink-0" />
            <div className="min-w-0">
              <p className="font-semibold">{t(`${K}.connect.problem.${problem}`)}</p>
              <p className="mt-0.5">{t(`${K}.connect.problem.${problem}Text`)}</p>
              {problem === 'support' ? null : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3 text-foreground"
                  disabled={reconnect.isPending || unsaved}
                  onClick={() => reconnect.mutate()}
                >
                  <RefreshCw className={cn('size-4', reconnect.isPending && 'animate-spin')} />
                  {t(`${K}.connect.reconnect`)}
                </Button>
              )}
            </div>
          </div>
        ) : null}

        <Credentials tokenHint={tokenHint} />

        <div className="flex flex-col gap-3 border-t border-border/70 pt-5 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{t(`${K}.connect.disconnect`)}</p>
            <p className="text-sm text-muted-foreground">
              {t(`${K}.connect.${unsaved ? 'saveFirst' : 'disconnectText'}`)}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="text-destructive hover:text-destructive"
            disabled={unsaved}
            onClick={() => setConfirming(true)}
          >
            <Unplug className="size-4" />
            {t(`${K}.connect.disconnectAction`)}
          </Button>
        </div>
      </CardContent>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t(`${K}.connect.confirmTitle`)}
        description={t(`${K}.connect.confirmText`)}
        confirmLabel={t(`${K}.connect.disconnectAction`)}
        confirmVariant="destructive"
        isLoading={disconnect.isPending}
        onConfirm={() =>
          disconnect.mutate(undefined, { onSuccess: () => setConfirming(false) })
        }
      />
    </Card>
  );
}
