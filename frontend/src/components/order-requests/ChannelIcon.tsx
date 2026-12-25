import { Send } from 'lucide-react';
import { InstagramGlyph } from '@/components/common/social-icons';
import type { ChatChannel } from '@/modules/order-requests/utils/conversation';

/** Yozishma kanali belgisi — xabarda, yozish maydonida va filtrda bir xil. */
export function ChannelIcon({
  channel,
  className,
}: {
  channel: ChatChannel;
  className?: string;
}) {
  return channel === 'instagram' ? (
    <InstagramGlyph className={className} />
  ) : (
    <Send className={className} />
  );
}
