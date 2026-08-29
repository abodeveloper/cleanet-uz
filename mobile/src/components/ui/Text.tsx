import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { cn } from '~/lib/utils';

/**
 * Yagona tipografiya. To'g'ridan-to'g'ri `<Text>` (react-native) ishlatilmasin —
 * shrift oilasi va rang shu yerda bir joyda hal qilinadi.
 */
export type TextVariant =
  | 'display'
  | 'title'
  | 'heading'
  | 'subheading'
  | 'body'
  | 'bodyStrong'
  | 'label'
  | 'caption'
  | 'mono';

export type TextTone =
  | 'default'
  | 'muted'
  | 'primary'
  | 'success'
  | 'warning'
  | 'destructive'
  | 'inverse';

const VARIANT: Record<TextVariant, string> = {
  display: 'font-bold text-4xl',
  title: 'font-bold text-2xl',
  heading: 'font-semibold text-lg',
  subheading: 'font-semibold text-md',
  body: 'font-sans text-base',
  bodyStrong: 'font-medium text-base',
  label: 'font-medium text-sm',
  caption: 'font-sans text-xs',
  mono: 'font-semibold text-base',
};

const TONE: Record<TextTone, string> = {
  default: 'text-foreground',
  muted: 'text-muted-foreground',
  primary: 'text-primary',
  success: 'text-success',
  warning: 'text-warning',
  destructive: 'text-destructive',
  inverse: 'text-primary-foreground',
};

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  tone?: TextTone;
  className?: string;
}

export function Text({
  variant = 'body',
  tone = 'default',
  className,
  ...props
}: TextProps) {
  return (
    <RNText
      {...props}
      className={cn(VARIANT[variant], TONE[tone], className)}
      // Tizim shrift o'lchamini cheklaymiz: 1.3x dan keyin kartalar buziladi,
      // lekin ko'zi ojiz xodim uchun kattalashtirish baribir ishlaydi.
      maxFontSizeMultiplier={props.maxFontSizeMultiplier ?? 1.3}
    />
  );
}
