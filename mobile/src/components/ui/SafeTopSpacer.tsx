import { createElement } from 'react';
import { View } from 'react-native';
import { useTopInset } from '~/lib/use-top-inset';

/**
 * Status bar / notch uchun bo'sh joy.
 *
 * Balandlik `useTopInset` dan (SafeArea + Constants.statusBarHeight).
 */
export function SafeTopSpacer({ extra = 0 }: { extra?: number }) {
  const top = useTopInset();
  const height = top + extra;
  if (height <= 0) return null;
  return createElement(View, {
    collapsable: false,
    style: {
      height,
      minHeight: height,
      width: '100%' as const,
    },
  });
}
