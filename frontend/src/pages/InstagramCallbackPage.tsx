import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { getErrorMessage } from '@/lib/app-toast';
import { useCompleteInstagramConnect } from '@/modules/instagram';

const SETTINGS_HREF = '/settings?tab=instagram';

/**
 * Meta ulash oynasidan qaytish manzili (Meta panelida ro'yxatga olingan
 * `META_REDIRECT_PATH`). Kod bir martalik — StrictMode'da ikkinchi marta
 * yuborilmasin, shuning uchun `sent` bayrog'i.
 */
export function InstagramCallbackPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const complete = useCompleteInstagramConnect();
  const sent = useRef(false);

  const code = params.get('code');
  const state = params.get('state');
  const metaError = params.get('error');

  useEffect(() => {
    if (sent.current || !code || !state) return;
    sent.current = true;
    complete.mutate({ code, state });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, state]);

  const cancelled = !code && Boolean(metaError);
  const missing = !code || !state;

  return (
    <div className="mx-auto max-w-lg py-10">
      <Card>
        <CardContent className="space-y-5 p-6">
          {complete.isSuccess ? (
            <>
              <Heading
                icon={<CheckCircle2 className="size-6 text-emerald-600" />}
                text={t('settings.instagram.callback.success', {
                  names: complete.data.connected.map((n) => `@${n}`).join(', '),
                })}
              />
              <p className="text-sm text-muted-foreground">
                {t('settings.instagram.callback.successHint')}
              </p>
              {complete.data.skipped.length ? (
                <InfoCallout tone="warning">
                  {t('settings.instagram.callback.skipped', {
                    names: complete.data.skipped.map((n) => `@${n}`).join(', '),
                  })}
                </InfoCallout>
              ) : null}
            </>
          ) : complete.isError || missing ? (
            <>
              <Heading
                icon={<XCircle className="size-6 text-destructive" />}
                text={
                  cancelled
                    ? t('settings.instagram.callback.cancelled')
                    : t('settings.instagram.callback.failed')
                }
              />
              {complete.isError ? (
                <p className="text-sm text-muted-foreground">
                  {getErrorMessage(complete.error)}
                </p>
              ) : null}
            </>
          ) : (
            <Heading
              icon={<Loader2 className="size-6 animate-spin text-primary" />}
              text={t('settings.instagram.callback.working')}
            />
          )}

          {complete.isPending ? null : (
            <Button asChild variant={complete.isSuccess ? 'default' : 'outline'}>
              <Link to={SETTINGS_HREF}>
                {t('settings.instagram.callback.back')}
              </Link>
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Heading({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-3">
      {icon}
      <h1 className="text-lg font-semibold">{text}</h1>
    </div>
  );
}
