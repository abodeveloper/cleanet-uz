import { Phone } from 'lucide-react-native';
import { Linking } from 'react-native';
import type { SwipeAction } from '~/components/ui';

/**
 * Ro'yxat qatorini chapga surganda chiqadigan «qo'ng'iroq» amali.
 *
 * Eng ko'p takrorlanadigan amal (mijoz, qarzdor, xodim, korxona rahbari),
 * shuning uchun bir joyda: raqam bo'lmasa amal umuman qo'shilmaydi.
 */
export function callSwipeAction(
  phone: string | null | undefined,
  label: string,
): SwipeAction[] {
  const value = phone?.trim();
  if (!value) return [];

  return [
    {
      label,
      icon: Phone,
      tone: 'success',
      onPress: () => void Linking.openURL(`tel:${value}`),
    },
  ];
}
