import {
  Archive,
  MessageCircle,
  PhoneCall,
  ScanFace,
  ShieldAlert,
  TriangleAlert,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import type { OverviewAlert } from '@/modules/companies';

export function alertIcon(code: OverviewAlert['code']): LucideIcon {
  switch (code) {
    case 'telegram_health':
      return MessageCircle;
    case 'telephony_incomplete':
      return PhoneCall;
    case 'archive_purge_ready':
    case 'archive_active':
      return Archive;
    case 'subscription_expired':
    case 'subscription_cancelled':
      return ShieldAlert;
    default:
      return TriangleAlert;
  }
}

export const ATTENTION_ICONS = { noAdmin: UserX, faceLogin: ScanFace };
