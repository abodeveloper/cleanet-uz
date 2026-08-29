import { useEffect, useRef } from 'react';
import {
  Pressable,
  TextInput,
  View,
  type TextInputKeyPressEvent,
} from 'react-native';
import { cn } from '~/lib/utils';
import { useThemeColors } from '~/theme/ThemeProvider';
import { Text } from './Text';

/**
 * 4 xonali OTP kataklari — bank/Telegram uslubi.
 * Bitta yashirin TextInput fokusni ushlaydi; kataklar faqat ko'rinish.
 */
export function OtpInput({
  length = 4,
  value,
  onChange,
  disabled = false,
  autoFocus = false,
  error = false,
}: {
  length?: number;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  error?: boolean;
}) {
  const colors = useThemeColors();
  const inputRef = useRef<TextInput>(null);
  const digits = value.replace(/\D/g, '').slice(0, length);

  useEffect(() => {
    if (autoFocus && !disabled) {
      const id = setTimeout(() => inputRef.current?.focus(), 120);
      return () => clearTimeout(id);
    }
  }, [autoFocus, disabled]);

  const focus = () => {
    if (!disabled) inputRef.current?.focus();
  };

  const onKeyPress = (event: TextInputKeyPressEvent) => {
    if (event.nativeEvent.key === 'Backspace' && digits.length > 0) {
      onChange(digits.slice(0, -1));
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="OTP"
      onPress={focus}
      disabled={disabled}
      className="relative"
    >
      <View className="flex-row justify-center gap-2">
        {Array.from({ length }, (_, index) => {
          const char = digits[index] ?? '';
          const active = digits.length === index && !disabled;
          return (
            <View
              key={index}
              className={cn(
                'h-13 w-11 items-center justify-center rounded-xl border-2 bg-card',
                error
                  ? 'border-destructive'
                  : active
                    ? 'border-primary'
                    : 'border-input',
                disabled && 'opacity-50',
              )}
            >
              <Text variant="heading" className="tabular-nums">
                {char}
              </Text>
            </View>
          );
        })}
      </View>

      <TextInput
        ref={inputRef}
        value={digits}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, length))}
        onKeyPress={onKeyPress}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={length}
        editable={!disabled}
        caretHidden
        style={{
          position: 'absolute',
          opacity: 0.02,
          height: 56,
          width: '100%',
          color: colors.foreground,
        }}
      />
    </Pressable>
  );
}
