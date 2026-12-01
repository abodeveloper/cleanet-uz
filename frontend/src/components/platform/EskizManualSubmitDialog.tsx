import { Check, Copy, ExternalLink, StickyNote } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { SmsTemplateSample } from '@/modules/platform-settings';

/**
 * Korxona nomi bor shablon — faqat Eskiz KABINETIDAN izoh bilan (2026-12-01).
 * Eskiz API (`POST /api/user/template`) izohni jimgina tashlaydi: moderator
 * korxona nomini o'zgarmas deb tasdiqlagan va boshqa korxonalarning kirish
 * SMS'i «moderatsiyadan o'tmagan» deb rad etilgan. Server ham API yo'lini
 * yopadi (`SmsSample.manual`).
 */
export function EskizManualSubmitDialog({
  tpl,
  copied,
  onCopy,
  onClose,
}: {
  tpl: SmsTemplateSample | null;
  copied: string | null;
  onCopy: (text: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const step = (n: number, text: string, action?: React.ReactNode) => (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-2 pt-0.5">
        <p className="text-sm">{text}</p>
        {action}
      </div>
    </li>
  );
  return (
    <Dialog open={tpl != null} onOpenChange={(o) => (o ? null : onClose())}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('settings.platform.smsPage.eskiz.manualTitle')}</DialogTitle>
          <DialogDescription>{t('settings.platform.smsPage.eskiz.manualDone')}</DialogDescription>
        </DialogHeader>
        {tpl ? (
          <DialogBody className="space-y-4">
            <InfoCallout tone="warning">{t('settings.platform.smsPage.eskiz.manualWhy')}</InfoCallout>
            <ol className="space-y-4">
              {step(
                1,
                t('settings.platform.smsPage.eskiz.manualStep1'),
                <>
                  <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm">{tpl.text}</p>
                  <Button type="button" variant="outline" size="sm" onClick={() => onCopy(tpl.text)}>
                    {copied === tpl.text ? <Check className="size-4" /> : <Copy className="size-4" />}
                    {copied === tpl.text
                      ? t('settings.platform.smsTemplateCopiedShort')
                      : t('settings.platform.smsPage.eskiz.manualCopyText')}
                  </Button>
                </>,
              )}
              {tpl.note
                ? step(
                    2,
                    t('settings.platform.smsPage.eskiz.manualStep2'),
                    <>
                      <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm">{tpl.note}</p>
                      <Button type="button" variant="outline" size="sm" onClick={() => onCopy(tpl.note!)}>
                        {copied === tpl.note ? <Check className="size-4" /> : <StickyNote className="size-4" />}
                        {copied === tpl.note
                          ? t('settings.platform.smsTemplateCopiedShort')
                          : t('settings.platform.smsPage.eskiz.manualCopyNote')}
                      </Button>
                    </>,
                  )
                : null}
              {step(tpl.note ? 3 : 2, t('settings.platform.smsPage.eskiz.manualStep3'))}
            </ol>
          </DialogBody>
        ) : null}
        <DialogFooter>
          <Button type="button" asChild>
            <a href="https://my.eskiz.uz/" target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" />
              {t('settings.platform.smsPage.eskiz.manualOpen')}
            </a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
