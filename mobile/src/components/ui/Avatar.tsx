import { Image } from 'expo-image';
import { View } from 'react-native';
import { mediaUrl } from '~/api/client';
import { cn } from '~/lib/utils';
import { Text } from './Text';

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/**
 * Ismning barqaror rangi — bir xodim ro'yxatda ham, kartada ham bir xil
 * rangda ko'rinsin (tasodifiy rang chalkashtiradi).
 */
const HUES = [
  'bg-primary/15 text-primary',
  'bg-info/15 text-info',
  'bg-warning/15 text-warning',
  'bg-destructive/15 text-destructive',
  'bg-success/15 text-success',
] as const;

function hueFor(name: string): string {
  let sum = 0;
  for (let i = 0; i < name.length; i += 1) sum += name.charCodeAt(i);
  return HUES[sum % HUES.length];
}

export function Avatar({
  name,
  url,
  size = 40,
  className,
}: {
  name: string;
  url?: string | null;
  size?: number;
  className?: string;
}) {
  const source = mediaUrl(url);

  if (source) {
    return (
      <Image
        source={{ uri: source }}
        style={{ width: size, height: size, borderRadius: size / 2 }}
        contentFit="cover"
        transition={150}
        cachePolicy="none"
        recyclingKey={url ?? name}
        accessibilityLabel={name}
      />
    );
  }

  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2 }}
      className={cn('items-center justify-center', hueFor(name), className)}
      accessibilityLabel={name}
    >
      <Text
        className={cn('font-bold', hueFor(name).split(' ')[1])}
        style={{ fontSize: Math.round(size * 0.36), lineHeight: size }}
      >
        {initials(name)}
      </Text>
    </View>
  );
}
