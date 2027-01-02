import { useState, type ReactNode } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { BackButton, ConfirmDialog } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

/** Onlayn to'lov bo'limining manzili; `pay` — qaysi tizim ochiq. */
export const ONLINE_PAY_URL = '/settings?tab=company-click';

/**
 * Bitta to'lov tizimini ulash sahifasi: yo'riqnoma alohida karta emas, har
 * bosqich o'z maydoni bilan (rahbar A variantni tanladi, 2027-01-02). Ilgari
 * ikkala tizimning yo'riqnomasi, izohi va formasi bitta uzun sahifada edi.
 */
export function SetupPage({
  icon,
  title,
  children,
}: {
  icon: string;
  title: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <BackButton to={ONLINE_PAY_URL} label={t('settings.onlinePay.title')} />
      <Card>
        <CardContent className="p-4 sm:p-6">
          <div className="flex items-center gap-3">
            <img src={icon} alt="" className="size-9 shrink-0 rounded-lg" />
            <h2 className="min-w-0 text-lg font-semibold">{title}</h2>
          </div>
          <ol className="mt-5 divide-y divide-border/60 border-t border-border/60">{children}</ol>
        </CardContent>
      </Card>
    </div>
  );
}

export function SetupStep({
  number,
  done,
  title,
  hint,
  children,
}: {
  number: number;
  done: boolean;
  title: string;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <li className="flex gap-3 py-5 last:pb-0 sm:gap-4">
      <span
        aria-hidden
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums',
          done
            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
            : 'bg-muted text-muted-foreground',
        )}
      >
        {done ? <Check className="size-4" /> : number}
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        <div className="space-y-1">
          <h3 className="pt-0.5 font-medium">{title}</h3>
          {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
        </div>
        {children}
      </div>
    </li>
  );
}

/**
 * Oxirgi bosqich: yoqish yoki o'chirish. Yoqilmagan paytda «Hozircha saqlash»
 * ham bor — kalitlarni bir kunda yig'ib bo'lmasligi mumkin.
 */
export function SetupSwitch({
  enabled,
  complete,
  dirty,
  saving,
  onLabel,
  offTitle,
  offHint,
  onTurnOn,
  onTurnOff,
  onSaveDraft,
  extra,
}: {
  enabled: boolean;
  /** Hamma kerakli maydon to'ldirilganmi. */
  complete: boolean;
  dirty: boolean;
  saving: boolean;
  onLabel: string;
  offTitle: string;
  offHint: string;
  onTurnOn: () => void;
  onTurnOff: () => Promise<unknown>;
  onSaveDraft: () => void;
  /** Yoqilgan paytdagi qo'shimcha amal (ulanishni tekshirish). */
  extra?: ReactNode;
}) {
  const { t } = useTranslation();
  const [confirmOff, setConfirmOff] = useState(false);
  if (enabled) {
    return (
      <div className="flex flex-wrap gap-2">
        {extra}
        <Button type="button" variant="outline" disabled={saving} onClick={() => setConfirmOff(true)}>
          {t('settings.onlinePay.turnOff')}
        </Button>
        <ConfirmDialog
          open={confirmOff}
          onOpenChange={setConfirmOff}
          title={offTitle}
          description={offHint}
          confirmLabel={t('settings.onlinePay.turnOff')}
          isLoading={saving}
          onConfirm={() => {
            // Xato bo'lsa xabar chiqadi, oyna esa ochiq qoladi.
            void onTurnOff().then(() => setConfirmOff(false), () => undefined);
          }}
        />
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!complete || saving} onClick={onTurnOn}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : null}
          {onLabel}
        </Button>
        {dirty ? (
          <Button type="button" variant="outline" disabled={saving} onClick={onSaveDraft}>
            {t('settings.onlinePay.saveDraft')}
          </Button>
        ) : null}
      </div>
      {!complete ? (
        <p className="text-sm text-muted-foreground">{t('settings.onlinePay.fillFirst')}</p>
      ) : null}
    </div>
  );
}
