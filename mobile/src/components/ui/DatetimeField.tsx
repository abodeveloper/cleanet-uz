import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
import { CalendarClock, CalendarDays, X } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { useFormatDate, useTranslation } from '~/i18n';
import {
  fromDatetimeLocalValue,
  fromDateLocalValue,
  fromPickedDate,
  toDatetimeLocalValue,
} from '~/lib/format-date';
import { cn } from '~/lib/utils';
import { useColorScheme } from '~/theme/ThemeProvider';
import { Button, IconButton } from './Button';
import { Text } from './Text';

type PickerMode = 'date' | 'datetime' | 'time';

/**
 * Sana/vaqt tanlash — platformalar bir-biridan juda farq qiladi, shuning
 * uchun butun mantiq shu yerda. Ekranlarda `DateTimePicker` to'g'ridan-to'g'ri
 * ishlatilmasin:
 *
 * - **Android'da `mode="datetime"` YO'Q.** Kutubxonada faqat `date` va `time`
 *   dialoglari bor; `datetime` bersang `pickers['datetime']` topilmay,
 *   yopilishda «Cannot read property 'dismiss' of undefined» bilan yiqiladi.
 *   Shuning uchun bu yerda sana → vaqt zanjiri imperativ ochiladi.
 * - **iOS'da `display="inline"` picker o'zi yopilmaydi** — «Qo'llash» tugmasi
 *   bo'lmasa foydalanuvchi undan chiqa olmaydi (oldin shunday edi). Picker
 *   joyida ochiladi: maydon varaq ichida ham turishi mumkin, ustiga yana bir
 *   modal qo'yish esa varaqni chalkashtiradi.
 */
function openAndroidPicker(
  mode: PickerMode,
  value: Date,
  onPicked: (date: Date) => void,
  minimumDate?: Date,
) {
  if (mode === 'time') {
    DateTimePickerAndroid.open({
      value,
      mode: 'time',
      is24Hour: true,
      onChange: (event, time) => {
        if (event.type === 'set' && time) onPicked(time);
      },
    });
    return;
  }
  DateTimePickerAndroid.open({
    value,
    mode: 'date',
    minimumDate,
    onChange: (event, date) => {
      if (event.type !== 'set' || !date) return;
      if (mode === 'date') {
        onPicked(date);
        return;
      }
      // Sana tanlandi — endi vaqt. Boshlang'ich qiymat eski vaqtni saqlaydi.
      DateTimePickerAndroid.open({
        value,
        mode: 'time',
        is24Hour: true,
        onChange: (timeEvent, time) => {
          if (timeEvent.type !== 'set' || !time) return;
          const merged = new Date(date);
          merged.setHours(time.getHours(), time.getMinutes(), 0, 0);
          onPicked(merged);
        },
      });
    },
  });
}

/** Trigger tugma + platformaga mos tanlash oqimi. */
function PickerField({
  label,
  hint,
  error,
  mode,
  value,
  display,
  onPicked,
  onClear,
  minimumDate,
}: {
  /** Undan oldingi kunni tanlab bo'lmaydi (masalan o'tgan kun). */
  minimumDate?: Date;
  /** Yo'q bo'lsa maydon yalang tugma bo'lib chiqadi (ekran boshidagi sana). */
  label?: string;
  hint?: string;
  error?: string;
  mode: PickerMode;
  /** Tugmadagi matn; bo'sh bo'lsa «Tanlang» (yorliqsiz holatda `label`). */
  display: string;
  value: Date;
  onPicked: (date: Date) => void;
  onClear?: () => void;
}) {
  const { t } = useTranslation();
  const scheme = useColorScheme();
  // iOS «qoralama»: «Qo'llash» bosilmaguncha maydon qiymati o'zgarmaydi.
  const [draft, setDraft] = useState<Date | null>(null);

  const open = () => {
    if (Platform.OS === 'android') {
      openAndroidPicker(mode, value, onPicked, minimumDate);
      return;
    }
    setDraft(value);
  };

  return (
    <View className="gap-2">
      {label ? (
        <Text variant="label" tone="muted">
          {label}
        </Text>
      ) : null}
      <View className="flex-row items-center gap-2">
        {/* Yorliq ustida turgan bo'lsa tugma uni takrorlamaydi. */}
        <Button
          label={display || (label ? t('common.actions.select') : '')}
          icon={mode === 'date' ? CalendarDays : CalendarClock}
          variant="outline"
          className={cn('flex-1', error && 'border-destructive')}
          onPress={open}
        />
        {/* Tanlangan sanani olib tashlash — «muddat yo'q» ham to'g'ri
            javob (qarz muddatini bekor qilish shu orqali bo'ladi). */}
        {onClear ? (
          <IconButton
            icon={X}
            accessibilityLabel={t('common.dateFilter.clear')}
            onPress={onClear}
          />
        ) : null}
      </View>
      {error ? (
        <Text variant="caption" tone="destructive">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}

      {/* iOS: picker joyida ochiladi (varaq ichida ham ishlashi kerak,
          shuning uchun ustiga modal qo'yilmaydi) + yopish tugmasi. */}
      {draft !== null ? (
        <View className="gap-2 rounded-xl border border-border bg-card p-2">
          <DateTimePicker
            value={draft}
            mode={mode}
            // iOS'da soat uchun «inline» ko'rinish yo'q — g'ildirak.
            display={mode === 'time' ? 'spinner' : 'inline'}
            minimumDate={minimumDate}
            themeVariant={scheme === 'dark' ? 'dark' : 'light'}
            onChange={(_event, date) => {
              if (date) setDraft(date);
            }}
          />
          <Button
            label={t('common.dateFilter.apply')}
            fullWidth
            haptic="success"
            onPress={() => {
              onPicked(draft);
              setDraft(null);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

function parseLocalDatetime(value: string): Date {
  const iso = fromDatetimeLocalValue(value);
  return iso ? new Date(iso) : new Date();
}

/** Mahalliy `datetime-local` qiymati — qayta qo'ng'iroq vaqtini tanlash uchun. */
export function DatetimeField({
  label,
  hint,
  error,
  value,
  onChange,
}: {
  label: string;
  /** Maydon nima uchun kerakligini tushuntiruvchi qator. */
  hint?: string;
  error?: string;
  value: string;
  onChange: (localValue: string) => void;
}) {
  const { formatDateTime } = useFormatDate();
  const picked = value ? parseLocalDatetime(value) : new Date();

  return (
    <PickerField
      label={label}
      hint={hint}
      error={error}
      mode="datetime"
      value={picked}
      display={value ? formatDateTime(picked) : ''}
      onPicked={(date) =>
        onChange(toDatetimeLocalValue(fromPickedDate(date) ?? ''))
      }
      onClear={value ? () => onChange('') : undefined}
    />
  );
}

/**
 * Kunlik muddat (`YYYY-MM-DD`) — qarz qaytarish va'dasi.
 * Soat so'ralmaydi; saqlashda kun oxiri (Toshkent) yoziladi.
 */
export function DateLocalField({
  label,
  hint,
  error,
  value,
  onChange,
  minimumDate,
}: {
  label: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (localValue: string) => void;
  minimumDate?: Date;
}) {
  const { formatDate } = useFormatDate();
  const iso = value ? fromDateLocalValue(value) : undefined;
  const picked = iso ? new Date(iso) : new Date();

  return (
    <PickerField
      label={label}
      hint={hint}
      error={error}
      mode="date"
      value={picked}
      display={value ? formatDate(picked) : ''}
      minimumDate={minimumDate}
      onPicked={(date) => {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        onChange(`${y}-${m}-${d}`);
      }}
      onClear={value ? () => onChange('') : undefined}
    />
  );
}

/**
 * `Date` bilan ishlaydigan maydon — chiqim sanasi, kassa kuni, obuna muddati,
 * yetkazish vaqti (`mode="datetime"`).
 */
export function DateField({
  label,
  hint,
  error,
  mode = 'date',
  value,
  onChange,
}: {
  label?: string;
  hint?: string;
  error?: string;
  mode?: PickerMode;
  value: Date;
  onChange: (date: Date) => void;
}) {
  const { formatDate, formatDateTime } = useFormatDate();

  return (
    <PickerField
      label={label}
      hint={hint}
      error={error}
      mode={mode}
      value={value}
      display={mode === 'datetime' ? formatDateTime(value) : formatDate(value)}
      onPicked={onChange}
    />
  );
}

/**
 * Faqat soat (`HH:mm`) — kelishilgan vaqt oralig'ining boshi/oxiri
 * (`TimeWindowField`). Sana alohida tanlanadi.
 */
export function TimeField({
  label,
  value,
  onChange,
}: {
  label?: string;
  value: string;
  onChange: (clock: string) => void;
}) {
  const picked = new Date();
  const [h, m] = value ? value.split(':').map(Number) : [12, 0];
  picked.setHours(h, m, 0, 0);
  return (
    <PickerField
      label={label}
      mode="time"
      value={picked}
      display={value}
      onPicked={(date) =>
        onChange(
          `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`,
        )
      }
    />
  );
}
