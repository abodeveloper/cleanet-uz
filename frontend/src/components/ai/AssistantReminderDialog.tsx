import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DateTimeField } from '@/components/ui/date-field';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { fromDatetimeLocalValue, toDatetimeLocalValue } from '@/lib/format-date';
import { REMINDER_REPEATS, type ReminderRepeat, type ReportKind } from '@/modules/ai-assistant/alerts';
import { alertsApi } from '@/modules/ai-assistant/alerts-api';

/** Server bilan bir xil (`REMIND_MAX_DAYS`). */
const MAX_DAYS = 366;
const DAY = 86_400_000;
const localIn = (ms: number) => toDatetimeLocalValue(new Date(Date.now() + ms).toISOString());

const QUICK = [
  ['orderRequests.outcome.quick.in30', () => localIn(30 * 60_000)],
  ['orderRequests.outcome.quick.inHourShort', () => localIn(60 * 60_000)],
  ['assistant.alerts.tomorrow9', () => `${localIn(DAY).slice(0, 10)}T09:00`],
] as const;

/** Eslatma qo'yish va tahrirlash — bitta oyna, chatsiz (savol chegarasi sarflanmaydi). */
export function AssistantReminderDialog({
  reminder,
  onClose,
  onSaved,
}: {
  /** Tahrirlanayotgani; `null` — yangi. */
  reminder: {
    id: string;
    text: string;
    dueAt: string;
    repeat?: ReminderRepeat | null;
    report?: ReportKind | null;
  } | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(reminder?.text ?? '');
  const [when, setWhen] = useState(toDatetimeLocalValue(reminder?.dueAt));
  const [repeat, setRepeat] = useState<ReminderRepeat | 'once'>(reminder?.repeat ?? 'once');
  const [problem, setProblem] = useState<'past' | 'tooFar' | null>(null);
  const [saving, setSaving] = useState(false);

  const pick = (next: string) => {
    setWhen(next);
    setProblem(null);
  };

  const save = async () => {
    const dueAt = fromDatetimeLocalValue(when);
    if (!text.trim() || !dueAt || saving) return;
    const ahead = new Date(dueAt).getTime() - Date.now();
    if (ahead < 60_000) return setProblem('past');
    if (ahead > MAX_DAYS * DAY) return setProblem('tooFar');
    setSaving(true);
    try {
      const input = { text: text.trim(), dueAt, repeat: repeat === 'once' ? null : repeat };
      await (reminder ? alertsApi.updateReminder(reminder.id, input) : alertsApi.addReminder(input));
      appToast.success('assistant.alerts.saved');
      onSaved();
      onClose();
    } catch (err) {
      appToast.fromError(err);
      // Yuborilib bo'lgan yoki chegara to'lgan — ro'yxat haqiqiy holatni ko'rsatsin.
      onSaved();
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t(reminder ? 'assistant.alerts.editTitle' : 'assistant.alerts.addTitle')}
          </DialogTitle>
          <DialogDescription>
            {reminder?.report
              ? t('assistant.alerts.reportRow', {
                  name: t(`assistant.alerts.report.${reminder.report}`).toLocaleLowerCase(),
                })
              : t('assistant.alerts.dialogHint')}
          </DialogDescription>
        </DialogHeader>
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <DialogBody className="grid gap-4">
            {/* Hisobotda matn yo'q — nima yuborilishi tepada, faqat vaqti o'zgaradi. */}
            {!reminder?.report && (
            <div className="grid gap-1.5">
              <Label htmlFor="reminder-text">{t('assistant.alerts.textLabel')}</Label>
              <Textarea
                id="reminder-text"
                autoFocus
                rows={2}
                maxLength={300}
                value={text}
                placeholder={t('assistant.alerts.textPlaceholder')}
                onChange={(e) => setText(e.target.value)}
              />
            </div>
            )}
            <div className="grid gap-1.5">
              <Label>{t('assistant.alerts.whenLabel')}</Label>
              <DateTimeField
                value={when}
                required
                max={localIn(MAX_DAYS * DAY).slice(0, 10)}
                aria-label={t('assistant.alerts.whenLabel')}
                onChange={pick}
              />
              {problem ? (
                <p role="alert" className="text-xs text-destructive">
                  {t(`assistant.alerts.${problem}`)}
                </p>
              ) : null}
              <div className="mt-1 flex flex-wrap gap-2">
                {QUICK.map(([label, at]) => (
                  <Button
                    key={label}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => pick(at())}
                  >
                    {t(label)}
                  </Button>
                ))}
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="reminder-repeat">{t('assistant.alerts.repeatLabel')}</Label>
              <Select value={repeat} onValueChange={(v) => setRepeat(v as typeof repeat)}>
                <SelectTrigger id="reminder-repeat" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(['once', ...REMINDER_REPEATS] as const).map((r) => (
                    <SelectItem key={r} value={r}>
                      {t(`assistant.alerts.repeat.${r}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
            <Button type="submit" disabled={!text.trim() || !when || saving}>
              {t('common.actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
