import { useState } from 'react';
import { View } from 'react-native';
import { BriefcaseBusiness, LogOut, UserPlus } from 'lucide-react-native';
import {
  currentPeriod,
  durationText,
  gapBefore,
  lastEndedPeriod,
  periodDuration,
  useEmployment,
  useRehire,
  useTerminateEmployment,
} from '@/modules/users';
import {
  Button,
  Card,
  CardHeader,
  DateField,
  Sheet,
  SkeletonList,
  Text,
  TextField,
} from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { pickedDayKey } from '~/lib/format-date';

/**
 * Xodimning ISH DAVRI — web'dagi `EmploymentCard` ning mobil ko'rinishi.
 *
 * Bo'shatish va qayta ishga olish shu yerda: rahbar ko'pincha telefon
 * bilan sexda turadi. Sanani TUZATISH (kiritishdagi xato) esa faqat
 * web'da — u muhrlangan oy chegaralarini ko'rsatib, bir necha davrni
 * solishtirishni talab qiladi.
 */
export function EmploymentSection({
  workerId,
  canManage,
}: {
  workerId: string;
  canManage: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const { data: info, isLoading } = useEmployment(workerId);
  const terminate = useTerminateEmployment(workerId);
  const rehire = useRehire(workerId);
  const [sheet, setSheet] = useState<'terminate' | 'rehire' | null>(null);
  const [day, setDay] = useState(new Date());
  const [reason, setReason] = useState('');

  if (isLoading || !info) return <SkeletonList count={1} />;

  const open = currentPeriod(info);
  const lastEnded = lastEndedPeriod(info);

  const openSheet = (kind: 'terminate' | 'rehire') => {
    setDay(new Date());
    setReason('');
    setSheet(kind);
  };

  const submit = () => {
    const key = pickedDayKey(day);
    const done = { onSuccess: () => setSheet(null) };
    if (sheet === 'terminate') {
      terminate.mutate({ endedOn: key, reason: reason.trim() || undefined }, done);
    } else if (sheet === 'rehire') {
      rehire.mutate({ startedOn: key }, done);
    }
  };

  return (
    <>
      <Card>
        <CardHeader
          title={t('users.employment.title')}
          subtitle={t('users.employment.hint')}
          icon={BriefcaseBusiness}
          iconTone="primary"
        />
        <Text variant="bodyStrong">
          {open
            ? t('users.employment.since', { date: formatDateAbsolute(open.startedOn) })
            : lastEnded?.endedOn
              ? t('users.employment.leftOn', { date: formatDateAbsolute(lastEnded.endedOn) })
              : ''}
        </Text>
        <View className="gap-1">
          {info.periods.map((p, index) => {
            // Web bilan bir xil: sana oralig'i + davomiyligi, davrlar
            // orasida tanaffus («oylik hisoblanmagan»).
            const dur = durationText(periodDuration(p, pickedDayKey(new Date())));
            const gap = gapBefore(info.periods, index);
            return (
              <View key={p.id} className="gap-0.5">
                <Text variant={p.endedOn ? 'body' : 'bodyStrong'}>
                  {`${formatDateAbsolute(p.startedOn)} → ${
                    p.endedOn ? formatDateAbsolute(p.endedOn) : t('users.employment.now')
                  } · ${t(dur.key, dur.params)}`}
                </Text>
                {p.endReason ? (
                  <Text variant="caption" tone="muted">
                    {t('users.employment.reasonLine', { reason: p.endReason })}
                  </Text>
                ) : null}
                {gap ? (
                  <Text variant="caption" tone="muted">
                    {t('users.employment.gap', { days: gap })}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
        {canManage ? (
          <Button
            label={open ? t('users.employment.terminate') : t('users.employment.rehire')}
            icon={open ? LogOut : UserPlus}
            variant={open ? 'outline' : 'primary'}
            fullWidth
            onPress={() => openSheet(open ? 'terminate' : 'rehire')}
          />
        ) : null}
      </Card>

      <Sheet
        visible={sheet !== null}
        onClose={() => setSheet(null)}
        title={
          sheet === 'terminate'
            ? t('users.employment.terminateTitle')
            : t('users.employment.rehireTitle')
        }
        subtitle={
          sheet === 'terminate'
            ? t('users.employment.terminateDescription')
            : t('users.employment.rehireDescription')
        }
      >
        <DateField
          label={
            sheet === 'terminate'
              ? t('users.employment.endedOn')
              : t('users.employment.startedOn')
          }
          hint={sheet === 'terminate' ? t('users.employment.endedOnHint') : undefined}
          value={day}
          onChange={setDay}
        />
        {sheet === 'terminate' ? (
          <TextField
            label={t('users.employment.reason')}
            placeholder={t('users.employment.reasonPlaceholder')}
            value={reason}
            onChangeText={setReason}
          />
        ) : null}
        <Button
          label={
            sheet === 'terminate'
              ? t('users.employment.terminate')
              : t('users.employment.rehire')
          }
          size="lg"
          fullWidth
          variant={sheet === 'terminate' ? 'destructive' : 'primary'}
          loading={terminate.isPending || rehire.isPending}
          onPress={submit}
        />
      </Sheet>
    </>
  );
}
