import { useAiEnabled } from '@/modules/companies/hooks/useCompanyBranding';
import { useState } from 'react';
import { ExternalLink, Loader2, Sparkles, Unplug } from 'lucide-react';
import { useTranslation, useFormatDate } from '@/i18n';
import {
  ConfirmDialog,
  InfoCallout,
  LoadingState,
  SectionHeader,
} from '@/components/common';
import { InstagramGlyph } from '@/components/common/social-icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import {
  useDisconnectInstagram,
  useInstagramStatus,
  useSetInstagramAi,
  useStartInstagramConnect,
  type InstagramAccountView,
} from '@/modules/instagram';

/**
 * Korxonaning Instagram Direct'i — platforma Meta ilovasi orqali ulanadi.
 * Ulangan hisobga yozilgan xabar «Murojaatlar»ga tushadi, javob shu yerdan.
 */
export function InstagramConnectTab() {
  const { t } = useTranslation();
  const { data, isLoading } = useInstagramStatus();
  const aiAllowed = useAiEnabled();
  const start = useStartInstagramConnect();
  const disconnect = useDisconnectInstagram();
  const setAi = useSetInstagramAi();
  const [removing, setRemoving] = useState<InstagramAccountView | null>(null);

  if (isLoading || !data) return <LoadingState kind="data" />;

  const hasAccounts = data.accounts.length > 0;

  return (
    <Card>
      <SectionHeader
        icon={InstagramGlyph}
        title={t('settings.instagram.title')}
        description={t('settings.instagram.description')}
        action={
          hasAccounts ? (
            <Badge variant="success">{t('settings.instagram.statusOn')}</Badge>
          ) : (
            <Badge variant="muted">{t('settings.instagram.statusOff')}</Badge>
          )
        }
      />
      <CardContent className="space-y-5">
        {!data.available ? (
          <InfoCallout tone="warning">
            {t('settings.instagram.unavailable')}
          </InfoCallout>
        ) : null}

        {hasAccounts ? (
          <ul className="divide-y rounded-lg border">
            {data.accounts.map((acc) => (
              <AccountRow
                key={acc.id}
                account={acc}
                onRemove={() => setRemoving(acc)}
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t('settings.instagram.empty')}
          </p>
        )}

        {hasAccounts ? (
          <p className="text-xs text-muted-foreground">
            {t('settings.instagram.allowMessagesHint')}
          </p>
        ) : null}

        {hasAccounts ? (
          <div className="flex items-start gap-3 rounded-lg border p-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Sparkles className="size-4" />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-medium">{t('settings.instagram.aiTitle')}</p>
              <p className="text-xs text-muted-foreground">
                {t('settings.instagram.aiHint')}
              </p>
            </div>
            <Switch
              checked={data.aiEnabled}
              disabled={setAi.isPending}
              onCheckedChange={(v) => setAi.mutate(v)}
              aria-label={t('settings.instagram.aiTitle')}
            />
          </div>
        ) : null}
        {/* Super admin AI'ni o'chirgan: o'chirgich yoqilgan bo'lsa ham server
            AI'ni chaqirmaydi (`resolveLlmConfig`) — rahbar buni bilsin. */}
        {hasAccounts && data.aiEnabled && !aiAllowed ? (
          <InfoCallout tone="warning">
            {t('settings.instagram.aiBlocked')}
          </InfoCallout>
        ) : null}

        {data.available ? (
          <div className="space-y-2">
            <Button
              type="button"
              variant={hasAccounts ? 'outline' : 'default'}
              disabled={start.isPending}
              onClick={() => start.mutate()}
            >
              {start.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ExternalLink className="size-4" />
              )}
              {hasAccounts
                ? t('settings.instagram.connectMore')
                : t('settings.instagram.connect')}
            </Button>
            <p className="text-xs text-muted-foreground">
              {t('settings.instagram.connectHint')}
            </p>
          </div>
        ) : null}
      </CardContent>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title={t('settings.instagram.disconnectTitle')}
        description={t('settings.instagram.disconnectConfirm', {
          username: removing?.username ?? removing?.igAccountId ?? '',
        })}
        confirmLabel={t('settings.instagram.disconnect')}
        confirmVariant="destructive"
        isLoading={disconnect.isPending}
        onConfirm={() => {
          if (!removing) return;
          disconnect.mutate(removing.id, {
            onSuccess: () => setRemoving(null),
          });
        }}
      />
    </Card>
  );
}

function AccountRow({
  account,
  onRemove,
}: {
  account: InstagramAccountView;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  return (
    <li className="flex flex-wrap items-start gap-3 p-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        <InstagramGlyph className="size-4" />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">
            {account.username ? `@${account.username}` : account.igAccountId}
          </span>
          {account.subscribed ? (
            <Badge variant="success">{t('settings.instagram.subscribed')}</Badge>
          ) : (
            <Badge variant="warning">
              {t('settings.instagram.notSubscribed')}
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {t('settings.instagram.connectedAt', {
            date: formatDateTime(account.connectedAt),
          })}
        </p>
        {account.lastError ? (
          <p className="text-xs text-destructive">
            {t('settings.instagram.lastError', { error: account.lastError })}
          </p>
        ) : null}
      </div>
      <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
        <Unplug className="size-4" />
        {t('settings.instagram.disconnect')}
      </Button>
    </li>
  );
}
